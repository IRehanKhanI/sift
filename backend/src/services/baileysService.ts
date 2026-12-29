import fs from "node:fs";
import { Boom } from "@hapi/boom";
import makeWASocket, {
  Browsers,
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
  type Chat,
  type ChatUpdate,
  type Contact,
  type WAMessage,
  type WASocket
} from "@whiskeysockets/baileys";
import pino from "pino";
import QRCode from "qrcode";
import type { AppRepositories } from "../repositories/interfaces";
import { normalizePhoneNumber, type UpsertWhatsAppContactInput } from "../types/models";
import { ContactNotWhitelistedError, type IngestionService } from "./ingestionService";

export type WhatsAppConnectionStatus =
  | "connected"
  | "connecting"
  | "qr_ready"
  | "awaiting_pairing_code"
  | "disconnected";

export interface WhatsAppStatusSnapshot {
  status: WhatsAppConnectionStatus;
  pairingCode: string | null;
  qrCode: string | null;
  qr_data_url: string | null;
  linkedPhone: string | null;
  last_error: string | null;
}

export interface WhatsAppManager {
  getStatus(): WhatsAppStatusSnapshot;
  requestPairingCode(phoneNumber: string): Promise<string>;
  resyncContacts(): Promise<number>;
  start(): Promise<void>;
  logout(): Promise<void>;
  stop(): void;
}

function extractIndividualJidAndPhone(jid: string | null | undefined): {
  jid: string;
  phone: string;
} | null {
  if (!jid) return null;
  if (jid === "status@broadcast" || jid.endsWith("@g.us") || jid.endsWith("@broadcast")) {
    return null;
  }
  if (!jid.endsWith("@s.whatsapp.net")) {
    return null;
  }
  const localPart = jid.replace(/@s\.whatsapp\.net$/i, "").split(":")[0];
  const digits = normalizePhoneNumber(localPart);
  if (digits.length < 5) {
    return null;
  }
  return { jid: `${digits}@s.whatsapp.net`, phone: digits };
}

function extractPhoneFromJid(jid: string | null | undefined): string | null {
  if (!jid) return null;
  if (jid === "status@broadcast" || jid.endsWith("@g.us") || jid.endsWith("@broadcast")) {
    return null;
  }
  const stripped = jid.split(":")[0].replace(/@s\.whatsapp\.net$/i, "");
  const digits = normalizePhoneNumber(stripped);
  return digits.length >= 5 ? digits : null;
}

function extractMessageContent(msg: WAMessage): {
  text: string | null;
  hasImage: boolean;
  caption: string | null;
} {
  const content = msg.message;
  if (!content) {
    return { text: null, hasImage: false, caption: null };
  }

  const imageMessage =
    content.imageMessage ??
    content.ephemeralMessage?.message?.imageMessage ??
    content.viewOnceMessage?.message?.imageMessage ??
    content.viewOnceMessageV2?.message?.imageMessage;

  if (imageMessage) {
    const caption = imageMessage.caption?.trim() || null;
    return { text: caption, hasImage: true, caption };
  }

  const text =
    content.conversation ??
    content.extendedTextMessage?.text ??
    content.ephemeralMessage?.message?.conversation ??
    content.ephemeralMessage?.message?.extendedTextMessage?.text ??
    null;

  const cleaned = text?.trim() || null;
  return { text: cleaned, hasImage: false, caption: null };
}

function formatPairingError(error: unknown): string {
  const rawMessage = error instanceof Error ? error.message : String(error ?? "Pairing failed.");
  if (/rate[-_\s]?overlimit|429/i.test(rawMessage)) {
    return "rate-overlimit: Too many pairing code requests. Wait a minute and try again.";
  }
  return rawMessage;
}

export class BaileysWhatsAppService implements WhatsAppManager {
  private socket: WASocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private stopping = false;
  private status: WhatsAppConnectionStatus = "disconnected";
  private linkedPhone: string | null = null;
  private pairingCode: string | null = null;
  private qrCode: string | null = null;
  private qrDataUrl: string | null = null;
  private lastError: string | null = null;

  private pendingPairingPhone: string | null = null;
  private pairingCodeRequested = false;
  private pendingPairWaiters: Array<{
    resolve: (code: string) => void;
    reject: (error: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }> = [];

  private readonly logger = pino({ level: "silent" });

  constructor(
    private readonly authDir: string,
    private readonly repos: AppRepositories,
    private readonly ingestionService: IngestionService
  ) {
    fs.mkdirSync(this.authDir, { recursive: true });
  }

  getStatus(): WhatsAppStatusSnapshot {
    return {
      status: this.status,
      pairingCode: this.pairingCode,
      qrCode: this.qrCode,
      qr_data_url: this.qrDataUrl,
      linkedPhone: this.linkedPhone,
      last_error: this.lastError
    };
  }

  async requestPairingCode(rawPhoneNumber: string): Promise<string> {
    const cleanNumber = normalizePhoneNumber(rawPhoneNumber);
    if (cleanNumber.length < 7) {
      throw new Error("Enter a valid phone number including country code (digits only).");
    }

    if (this.status === "connected") {
      throw new Error("WhatsApp is already connected. Unlink first to pair a different account.");
    }

    this.pendingPairingPhone = cleanNumber;
    this.pairingCodeRequested = false;
    this.pairingCode = null;
    this.lastError = null;

    const currentSock = this.socket;
    if (currentSock && !currentSock.authState.creds.registered && this.qrCode !== null) {
      const code = await this.issuePairingCodeOnce(currentSock, cleanNumber);
      return code;
    }

    const waitPromise = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingPairWaiters = this.pendingPairWaiters.filter((entry) => entry.timer !== timer);
        reject(new Error("Timed out waiting for WhatsApp pairing handshake. Try again."));
      }, 25000);
      this.pendingPairWaiters.push({ resolve, reject, timer });
    });

    if (!currentSock || this.status === "disconnected") {
      void this.start();
    }

    return waitPromise;
  }

  async start(): Promise<void> {
    if (this.stopping) return;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    fs.mkdirSync(this.authDir, { recursive: true });
    if (!this.pendingPairingPhone) {
      this.status = "connecting";
    }
    this.lastError = null;

    const { state: authState, saveCreds } = await useMultiFileAuthState(this.authDir);
    let version: [number, number, number] | undefined;
    try {
      const latest = await fetchLatestBaileysVersion();
      version = latest.version;
    } catch {
      version = undefined;
    }

    const sock = makeWASocket({
      auth: authState,
      logger: this.logger,
      printQRInTerminal: false,
      browser: Browsers.ubuntu("Chrome"),
      version,
      markOnlineOnConnect: false,
      syncFullHistory: true,
      shouldSyncHistoryMessage: () => true
    });

    this.socket = sock;
    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", (update) => {
      void this.handleConnectionUpdate(sock, update);
    });

    sock.ev.on("messaging-history.set", ({ chats, contacts, messages }) => {
      const addedContacts = this.cacheContacts(contacts);
      const addedChats = this.cacheChats(chats);
      const addedMsgSenders = this.cacheMessageSenders(messages);
      const total = addedContacts + addedChats + addedMsgSenders;
      if (total > 0) {
        console.log(
          `Synced WhatsApp history: ${addedContacts} contacts, ${addedChats} chats, ${addedMsgSenders} senders.`
        );
      }
    });

    sock.ev.on("contacts.upsert", (contacts) => {
      const count = this.cacheContacts(contacts);
      if (count > 0) {
        console.log(`Synced ${count} WhatsApp contacts from contacts.upsert.`);
      }
    });

    sock.ev.on("contacts.update", (updates) => {
      this.cacheContacts(updates);
    });

    sock.ev.on("chats.upsert", (chats) => {
      const count = this.cacheChats(chats);
      if (count > 0) {
        console.log(`Synced ${count} WhatsApp chats from chats.upsert.`);
      }
    });

    sock.ev.on("chats.update", (updates) => {
      this.cacheChatUpdates(updates);
    });

    sock.ev.on("messages.upsert", (event) => {
      this.cacheMessageSenders(event.messages);
      if (event.type !== "notify" && event.type !== "append") return;
      void this.handleIncomingMessages(event.messages, sock, event.type);
    });
  }

  async resyncContacts(): Promise<number> {
    const sock = this.socket;
    if (!sock || this.status !== "connected") {
      throw new Error("WhatsApp is not connected yet.");
    }

    await sock.resyncAppState(
      ["critical_unblock_low", "regular_high", "regular_low", "critical_block", "regular"],
      true
    );
    return this.repos.whatsappContacts.list().length;
  }

  async logout(): Promise<void> {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    this.rejectPendingWaiters(new Error("WhatsApp session unlinked."));
    this.pendingPairingPhone = null;
    this.pairingCodeRequested = false;

    const currentSocket = this.socket;
    this.socket = null;

    if (currentSocket) {
      try {
        await currentSocket.logout();
      } catch {
        currentSocket.end(undefined);
      }
    }

    this.clearAuthState();
    this.status = "disconnected";
    this.linkedPhone = null;
    this.pairingCode = null;
    this.qrCode = null;
    this.qrDataUrl = null;
    this.lastError = null;

    if (!this.stopping) {
      this.scheduleReconnect(1000);
    }
  }

  stop(): void {
    this.stopping = true;
    this.rejectPendingWaiters(new Error("WhatsApp service stopped."));
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.socket?.end(undefined);
    this.socket = null;
  }

  private async issuePairingCodeOnce(sock: WASocket, cleanNumber: string): Promise<string> {
    if (this.pairingCodeRequested) {
      if (this.pairingCode) {
        return this.pairingCode;
      }
      throw new Error("Pairing code request already in progress.");
    }

    this.pairingCodeRequested = true;
    try {
      const code = await sock.requestPairingCode(cleanNumber);
      this.pairingCode = code;
      this.status = "awaiting_pairing_code";
      this.lastError = null;
      this.resolvePendingWaiters(code);
      return code;
    } catch (error) {
      const message = formatPairingError(error);
      this.lastError = message;
      this.pairingCodeRequested = false;
      this.pendingPairingPhone = null;
      const wrapped = new Error(message);
      this.rejectPendingWaiters(wrapped);
      throw wrapped;
    }
  }

  private resolvePendingWaiters(code: string): void {
    const waiters = this.pendingPairWaiters.splice(0, this.pendingPairWaiters.length);
    for (const waiter of waiters) {
      clearTimeout(waiter.timer);
      waiter.resolve(code);
    }
  }

  private rejectPendingWaiters(error: Error): void {
    const waiters = this.pendingPairWaiters.splice(0, this.pendingPairWaiters.length);
    for (const waiter of waiters) {
      clearTimeout(waiter.timer);
      waiter.reject(error);
    }
  }

  private async handleConnectionUpdate(
    sock: WASocket,
    update: {
      connection?: string;
      lastDisconnect?: { error?: Error | Boom };
      qr?: string;
    }
  ): Promise<void> {
    if (update.qr) {
      this.qrCode = update.qr;
      this.linkedPhone = null;
      this.lastError = null;

      try {
        this.qrDataUrl = await QRCode.toDataURL(update.qr, {
          width: 320,
          margin: 2
        });
      } catch {
        this.qrDataUrl = null;
      }

      if (
        this.pendingPairingPhone &&
        !sock.authState.creds.registered &&
        !this.pairingCodeRequested
      ) {
        try {
          await this.issuePairingCodeOnce(sock, this.pendingPairingPhone);
        } catch {
          return;
        }
        return;
      }

      if (!this.pairingCode) {
        this.status = "qr_ready";
      }
    }

    if (update.connection === "open") {
      this.status = "connected";
      this.pairingCode = null;
      this.pendingPairingPhone = null;
      this.pairingCodeRequested = false;
      this.qrCode = null;
      this.qrDataUrl = null;
      this.lastError = null;
      this.linkedPhone = extractPhoneFromJid(this.socket?.user?.id ?? null);
      console.log(`WhatsApp connected${this.linkedPhone ? ` (+${this.linkedPhone})` : ""}.`);
      const existingCached = this.repos.whatsappContacts.list().length;
      if (existingCached === 0) {
        setTimeout(() => {
          if (this.status === "connected" && this.socket === sock) {
            void this.resyncContacts()
              .then((count) => {
                console.log(`App-state contact resync finished (${count} cached).`);
              })
              .catch((error) => {
                console.warn("App-state contact resync failed:", error);
              });
          }
        }, 2000);
      }
    }

    if (update.connection === "close") {
      const error = update.lastDisconnect?.error;
      const statusCode =
        error instanceof Boom
          ? error.output?.statusCode
          : (error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;
      const isLoggedOut = statusCode === DisconnectReason.loggedOut;

      this.linkedPhone = null;
      this.status = "disconnected";
      this.lastError = error?.message ?? "Connection closed.";

      if (isLoggedOut) {
        console.log("WhatsApp logged out. Clearing auth state.");
        this.clearAuthState();
        this.qrCode = null;
        this.qrDataUrl = null;
        this.pairingCode = null;
        this.pendingPairingPhone = null;
        this.pairingCodeRequested = false;
        this.rejectPendingWaiters(new Error("WhatsApp logged out. Please request a new pairing code."));
      } else {
        this.pairingCodeRequested = false;
      }

      if (!this.stopping) {
        this.scheduleReconnect(isLoggedOut ? 1500 : 3000);
      }
    }
  }

  private cacheContacts(contacts: Array<Partial<Contact>>): number {
    const batch: UpsertWhatsAppContactInput[] = [];
    for (const contact of contacts) {
      const info =
        extractIndividualJidAndPhone(contact.jid) ??
        extractIndividualJidAndPhone(contact.id);
      if (!info) continue;
      batch.push({
        jid: info.jid,
        phone_number: info.phone,
        name: contact.name ?? contact.verifiedName ?? null,
        notify_name: contact.notify ?? null
      });
    }
    if (batch.length > 0) {
      this.repos.whatsappContacts.upsertMany(batch);
    }
    return batch.length;
  }

  private cacheChats(chats: Chat[]): number {
    const batch: UpsertWhatsAppContactInput[] = [];
    for (const chat of chats) {
      const info = extractIndividualJidAndPhone(chat.id);
      if (!info) continue;
      batch.push({
        jid: info.jid,
        phone_number: info.phone,
        name: chat.name ?? null,
        notify_name: null
      });
    }
    if (batch.length > 0) {
      this.repos.whatsappContacts.upsertMany(batch);
    }
    return batch.length;
  }

  private cacheChatUpdates(updates: ChatUpdate[]): void {
    const batch: UpsertWhatsAppContactInput[] = [];
    for (const update of updates) {
      const info = extractIndividualJidAndPhone(update.id);
      if (!info) continue;
      if (!update.name) continue;
      batch.push({
        jid: info.jid,
        phone_number: info.phone,
        name: update.name,
        notify_name: null
      });
    }
    if (batch.length > 0) {
      this.repos.whatsappContacts.upsertMany(batch);
    }
  }

  private cacheMessageSenders(messages: WAMessage[]): number {
    const batch: UpsertWhatsAppContactInput[] = [];
    for (const msg of messages) {
      if (msg.key.fromMe) continue;
      const info = extractIndividualJidAndPhone(msg.key.remoteJid);
      if (!info) continue;
      const pushName = msg.pushName?.trim() || null;
      batch.push({
        jid: info.jid,
        phone_number: info.phone,
        name: null,
        notify_name: pushName
      });
    }
    if (batch.length > 0) {
      this.repos.whatsappContacts.upsertMany(batch);
    }
    return batch.length;
  }

  private async handleIncomingMessages(
    messages: WAMessage[],
    sock: WASocket,
    eventType: string
  ): Promise<void> {
    for (const msg of messages) {
      try {
        const messageId = msg.key.id?.trim();
        if (!messageId) continue;

        const keyRecord = msg.key as {
          remoteJid?: string | null;
          participant?: string | null;
          senderPn?: string | null;
          remoteJidAlt?: string | null;
          fromMe?: boolean | null;
        };

        const rawJid = keyRecord.remoteJid ?? null;
        const senderPhone =
          extractPhoneFromJid(keyRecord.senderPn) ??
          extractPhoneFromJid(keyRecord.remoteJidAlt) ??
          extractPhoneFromJid(rawJid) ??
          extractPhoneFromJid(keyRecord.participant);

        if (!senderPhone) continue;

        const isSelfChat =
          Boolean(this.linkedPhone) && senderPhone === this.linkedPhone;
        const isFromMe = Boolean(keyRecord.fromMe);

        if (isFromMe && !isSelfChat) {
          continue;
        }

        const isWhitelisted = Boolean(this.repos.contacts.findActiveByPhone(senderPhone));
        const extracted = extractMessageContent(msg);
        if (!extracted.hasImage && !extracted.text) continue;

        console.log(
          `Baileys msg [${eventType}]: from=+${senderPhone} fromMe=${isFromMe} whitelisted=${isWhitelisted} hasImage=${extracted.hasImage} text="${extracted.text ?? ""}"`
        );

        if (!isWhitelisted) continue;
        if (this.repos.items.findByWhatsappMessageId(messageId)) continue;

        const tsRaw = msg.messageTimestamp;
        const tsSeconds =
          typeof tsRaw === "number"
            ? tsRaw
            : tsRaw && typeof tsRaw === "object" && "toNumber" in tsRaw
              ? tsRaw.toNumber()
              : Math.floor(Date.now() / 1000);
        const receivedAt = new Date(tsSeconds * 1000).toISOString();

        if (eventType === "append" && Date.now() - tsSeconds * 1000 > 120000) {
          continue;
        }

        let imageBuffer: Buffer | null = null;
        if (extracted.hasImage) {
          const downloaded = await downloadMediaMessage(
            msg,
            "buffer",
            {},
            {
              logger: this.logger,
              reuploadRequest: sock.updateMediaMessage
            }
          );
          imageBuffer = Buffer.isBuffer(downloaded) ? downloaded : Buffer.from(downloaded);
        }

        const itemType =
          extracted.hasImage && extracted.caption
            ? "image_with_caption"
            : extracted.hasImage
              ? "image"
              : "text";

        const result = await this.ingestionService.ingest({
          senderPhone,
          whatsappMessageId: messageId,
          textContent: extracted.text,
          itemType,
          receivedAt,
          imageBuffer,
          imageOriginalName: extracted.hasImage ? `${messageId}.jpg` : null
        });
        console.log(
          `Ingested msg ${messageId}: ${result.extracted_entries.length} entries, cost=${result.item.cost}`
        );
      } catch (error) {
        if (error instanceof ContactNotWhitelistedError) continue;
        console.error("Baileys message processing error:", error);
      }
    }
  }

  private scheduleReconnect(delayMs: number): void {
    if (this.reconnectTimer || this.stopping) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.start();
    }, delayMs);
  }

  private clearAuthState(): void {
    try {
      fs.rmSync(this.authDir, { recursive: true, force: true });
      fs.mkdirSync(this.authDir, { recursive: true });
    } catch (error) {
      console.error("Failed to clear Baileys auth directory:", error);
    }
  }
}
