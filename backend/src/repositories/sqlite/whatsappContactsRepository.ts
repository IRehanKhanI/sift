import type { Database } from "bun:sqlite";
import type { WhatsAppContactsRepository } from "../interfaces";
import {
  normalizePhoneNumber,
  type UpsertWhatsAppContactInput,
  type WhatsAppContact,
  type WhatsAppContactWithAllowed
} from "../../types/models";

interface WhatsAppContactRow {
  jid: string;
  phone_number: string;
  name: string | null;
  notify_name: string | null;
  updated_at: string;
}

export class SqliteWhatsAppContactsRepository implements WhatsAppContactsRepository {
  constructor(private readonly db: Database) {}

  upsertMany(contacts: UpsertWhatsAppContactInput[]): void {
    if (contacts.length === 0) {
      return;
    }

    const now = new Date().toISOString();
    const stmt = this.db.prepare(
      `INSERT INTO whatsapp_contacts (jid, phone_number, name, notify_name, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(jid) DO UPDATE SET
         phone_number = excluded.phone_number,
         name = COALESCE(NULLIF(excluded.name, ''), whatsapp_contacts.name),
         notify_name = COALESCE(NULLIF(excluded.notify_name, ''), whatsapp_contacts.notify_name),
         updated_at = excluded.updated_at`
    );

    const tx = this.db.transaction(() => {
      for (const contact of contacts) {
        const cleanPhone = normalizePhoneNumber(contact.phone_number);
        if (!contact.jid.endsWith("@s.whatsapp.net") || cleanPhone.length < 5) {
          continue;
        }
        const cleanName = contact.name?.trim() || null;
        const cleanNotify = contact.notify_name?.trim() || null;
        stmt.run(contact.jid, cleanPhone, cleanName, cleanNotify, now);
      }
    });
    tx();
  }

  list(search?: string): WhatsAppContactWithAllowed[] {
    const allowedRows = this.db
      .query("SELECT phone_number FROM allowed_contacts WHERE is_active = 1 AND phone_number IS NOT NULL")
      .all() as Array<{ phone_number: string }>;
    const allowedSet = new Set(allowedRows.map((row) => normalizePhoneNumber(row.phone_number)));

    const rows = this.db
      .query(
        `SELECT * FROM whatsapp_contacts
         ORDER BY LOWER(COALESCE(NULLIF(name, ''), NULLIF(notify_name, ''), phone_number)) ASC,
                  phone_number ASC`
      )
      .all() as WhatsAppContactRow[];

    const q = search?.trim().toLowerCase() ?? "";
    const qDigits = normalizePhoneNumber(q);

    return rows
      .filter((row) => {
        if (!q) return true;
        if (row.name?.toLowerCase().includes(q)) return true;
        if (row.notify_name?.toLowerCase().includes(q)) return true;
        if (row.phone_number.toLowerCase().includes(q)) return true;
        if (qDigits && row.phone_number.includes(qDigits)) return true;
        return false;
      })
      .map((row) => ({
        jid: row.jid,
        phone_number: row.phone_number,
        name: row.name,
        notify_name: row.notify_name,
        updated_at: row.updated_at,
        is_allowed: allowedSet.has(normalizePhoneNumber(row.phone_number))
      }));
  }

  findByPhone(phoneNumber: string): WhatsAppContact | null {
    const cleanPhone = normalizePhoneNumber(phoneNumber);
    if (!cleanPhone) {
      return null;
    }
    const row = this.db
      .query("SELECT * FROM whatsapp_contacts WHERE phone_number = ? ORDER BY updated_at DESC LIMIT 1")
      .get(cleanPhone) as WhatsAppContactRow | null;
    return row ?? null;
  }
}
