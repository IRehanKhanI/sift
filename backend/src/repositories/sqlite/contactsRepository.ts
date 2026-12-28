import type { Database } from "bun:sqlite";
import type { ContactsRepository } from "../interfaces";
import {
  normalizePhoneNumber,
  type AllowedContact,
  type CreateContactInput,
  type UpdateContactInput
} from "../../types/models";

interface ContactRow {
  id: number;
  display_name: string;
  whatsapp_match_name: string;
  phone_number: string | null;
  is_active: number;
  created_at: string;
}

function mapRow(row: ContactRow): AllowedContact {
  return {
    id: row.id,
    display_name: row.display_name,
    whatsapp_match_name: row.whatsapp_match_name,
    phone_number: row.phone_number,
    is_active: row.is_active === 1,
    created_at: row.created_at
  };
}

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

export class SqliteContactsRepository implements ContactsRepository {
  constructor(private readonly db: Database) {}

  list(): AllowedContact[] {
    const rows = this.db
      .query("SELECT * FROM allowed_contacts ORDER BY LOWER(display_name) ASC, id ASC")
      .all() as ContactRow[];
    return rows.map(mapRow);
  }

  listActive(): AllowedContact[] {
    const rows = this.db
      .query("SELECT * FROM allowed_contacts WHERE is_active = 1 ORDER BY LOWER(display_name) ASC, id ASC")
      .all() as ContactRow[];
    return rows.map(mapRow);
  }

  findById(id: number): AllowedContact | null {
    const row = this.db.query("SELECT * FROM allowed_contacts WHERE id = ?").get(id) as ContactRow | null;
    return row ? mapRow(row) : null;
  }

  findActiveByPhone(phone: string): AllowedContact | null {
    const normalizedTarget = normalizePhoneNumber(phone);
    if (!normalizedTarget) {
      return null;
    }

    const activeContacts = this.listActive();
    return (
      activeContacts.find((c) => {
        if (!c.phone_number) return false;
        return normalizePhoneNumber(c.phone_number) === normalizedTarget;
      }) ?? null
    );
  }

  findActiveBySenderName(senderName: string): AllowedContact | null {
    const target = normalizeName(senderName);
    if (!target) {
      return null;
    }

    const asPhone = this.findActiveByPhone(senderName);
    if (asPhone) {
      return asPhone;
    }

    const activeContacts = this.listActive();
    return (
      activeContacts.find(
        (c) =>
          normalizeName(c.whatsapp_match_name) === target ||
          normalizeName(c.display_name) === target
      ) ?? null
    );
  }

  create(input: CreateContactInput): AllowedContact {
    const now = new Date().toISOString();
    const isActive = input.is_active === false ? 0 : 1;
    const normalizedPhone = normalizePhoneNumber(input.phone_number);
    const displayName = input.display_name.trim();
    const matchName = input.whatsapp_match_name?.trim() || displayName;

    const result = this.db
      .prepare(
        `INSERT INTO allowed_contacts (display_name, whatsapp_match_name, phone_number, is_active, created_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(displayName, matchName, normalizedPhone, isActive, now);

    const created = this.findById(Number(result.lastInsertRowid));
    if (!created) {
      throw new Error("Failed to load newly created contact.");
    }
    return created;
  }

  update(id: number, input: UpdateContactInput): AllowedContact | null {
    const existing = this.findById(id);
    if (!existing) {
      return null;
    }

    const displayName = input.display_name !== undefined ? input.display_name.trim() : existing.display_name;
    const matchName =
      input.whatsapp_match_name !== undefined
        ? input.whatsapp_match_name.trim()
        : existing.whatsapp_match_name;
    const phoneNumber =
      input.phone_number !== undefined
        ? normalizePhoneNumber(input.phone_number)
        : existing.phone_number;
    const isActive = input.is_active !== undefined ? (input.is_active ? 1 : 0) : existing.is_active ? 1 : 0;

    this.db
      .prepare(
        `UPDATE allowed_contacts
         SET display_name = ?, whatsapp_match_name = ?, phone_number = ?, is_active = ?
         WHERE id = ?`
      )
      .run(displayName, matchName, phoneNumber, isActive, id);

    return this.findById(id);
  }

  delete(id: number): boolean {
    const result = this.db.prepare("DELETE FROM allowed_contacts WHERE id = ?").run(id);
    return result.changes > 0;
  }
}
