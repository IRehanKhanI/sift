import fs from "node:fs";
import { Boom } from "@hapi/boom";
import makeWASocket, {
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
  type WAMessage,
  type WASocket
} from "@whiskeysockets/baileys";
import pino from "pino";
import QRCode from "qrcode";
import qrcodeTerminal from "qrcode-terminal";
import type { AppRepositories } from "../repositories/interfaces";
import { normalizePhoneNumber } from "../types/models";
import { ContactNotWhitelistedError, type IngestionService } from "./ingestionService";

export type WhatsAppConnectionState = "connected" | "connecting" | "qr_ready" | "disconnected";

export interface WhatsAppStatusSnapshot {
  state: WhatsAppConnectionState;
  phone_number: string | null;
  qr: string | null;
  qr_data_url: string | null;
  last_error: string | null;
}

export interface WhatsAppManager {
  getStatus(): WhatsAppStatusSnapshot;
  start(): Promise<void>;
  logout(): Promise<void>;
  stop(): void;
}

function extractPhoneFromJid(jid: string | null | undefined): string | null {
  if (!jid) return null;
  if (jid === "status@broadcast" || jid.endsWith("@g.us")) {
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

export class BaileysWhatsAppService implements WhatsAppManager {
  private socket: WASocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private stopping = false;
  private state: WhatsAppConnectionState = "disconnected";
  private linkedPhone: string | null = null;
  private qrString: string | null = null;
  private qrDataUrl: string | null = null;
  private lastError: string | null = null;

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
      state: this.state,
      phone_number: this.linkedPhone,
      qr: this.qrString,
      qr_data_url: this.qrDataUrl,
      last_error: this.lastError
    };
  }

  async start(): Promise<void> {
    if (this.stopping) return;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    fs.mkdirSync(this.authDir, { recursive: true });
    this.state = "connecting";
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
      version,
      markOnlineOnConnect: false
    });

    this.socket = sock;
    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", (update) => {
      void this.handleConnectionUpdate(update);
    });

    sock.ev.on("messages.upsert", (event) => {
      if (event.type !== "notify") return;
      void this.handleIncomingMessages(event.messages, sock);
    });
  }

  async logout(): Promise<void> {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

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
    this.state = "disconnected";
    this.linkedPhone = null;
    this.qrString = null;
    this.qrDataUrl = null;
    this.lastError = null;

    if (!this.stopping) {
      this.scheduleReconnect(1000);
    }
  }

  stop(): void {
    this.stopping = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.socket?.end(undefined);
    this.socket = null;
  }

  private async handleConnectionUpdate(update: {
    connection?: string;
    lastDisconnect?: { error?: Error | Boom };
    qr?: string;
  }): Promise<void> {
    if (update.qr) {
      this.qrString = update.qr;
      this.state = "qr_ready";
      this.linkedPhone = null;
      this.lastError = null;
      qrcodeTerminal.generate(update.qr, { small: true });
      try {
        this.qrDataUrl = await QRCode.toDataURL(update.qr, {
          width: 320,
          margin: 2
        });
      } catch {
        this.qrDataUrl = null;
      }
    }

    if (update.connection === "open") {
      this.state = "connected";
      this.qrString = null;
      this.qrDataUrl = null;
      this.lastError = null;
      this.linkedPhone = extractPhoneFromJid(this.socket?.user?.id ?? null);
      console.log(`WhatsApp connected${this.linkedPhone ? ` (+${this.linkedPhone})` : ""}.`);
    }

    if (update.connection === "close") {
      const error = update.lastDisconnect?.error;
      const statusCode =
        error instanceof Boom ? error.output?.statusCode : (error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;
      const isLoggedOut = statusCode === DisconnectReason.loggedOut;

      this.linkedPhone = null;
      this.state = "disconnected";
      this.lastError = error?.message ?? "Connection closed.";

      if (isLoggedOut) {
        console.log("WhatsApp logged out. Clearing auth state and generating a new QR code.");
        this.clearAuthState();
        this.qrString = null;
        this.qrDataUrl = null;
      }

      if (!this.stopping) {
        this.scheduleReconnect(isLoggedOut ? 1500 : 3000);
      }
    }
  }

  private async handleIncomingMessages(messages: WAMessage[], sock: WASocket): Promise<void> {
    for (const msg of messages) {
      try {
        if (msg.key.fromMe) continue;
        const messageId = msg.key.id?.trim();
        if (!messageId) continue;

        const senderPhone = extractPhoneFromJid(msg.key.remoteJid);
        if (!senderPhone) continue;

        if (!this.repos.contacts.findActiveByPhone(senderPhone)) continue;
        if (this.repos.items.findByWhatsappMessageId(messageId)) continue;

        const extracted = extractMessageContent(msg);
        if (!extracted.hasImage && !extracted.text) continue;

        const tsRaw = msg.messageTimestamp;
        const tsSeconds =
          typeof tsRaw === "number"
            ? tsRaw
            : tsRaw && typeof tsRaw === "object" && "toNumber" in tsRaw
              ? tsRaw.toNumber()
              : Math.floor(Date.now() / 1000);
        const receivedAt = new Date(tsSeconds * 1000).toISOString();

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

        await this.ingestionService.ingest({
          senderPhone,
          whatsappMessageId: messageId,
          textContent: extracted.text,
          itemType,
          receivedAt,
          imageBuffer,
          imageOriginalName: extracted.hasImage ? `${messageId}.jpg` : null
        });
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
