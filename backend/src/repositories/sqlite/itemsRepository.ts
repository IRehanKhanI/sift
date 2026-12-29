import path from "node:path";
import type { Database } from "bun:sqlite";
import type { IngestedItemsRepository } from "../interfaces";
import type {
  CategoryItemsFilter,
  CreateIngestedItemInput,
  CreateSlipEntryInput,
  IngestedItem,
  ItemStatus,
  ItemType,
  SlipEntryRecord,
  SlipEntryWithItemMeta,
  UpdateSlipEntryInput
} from "../../types/models";

interface ItemRow {
  id: number;
  contact_id: number;
  whatsapp_message_id: string | null;
  sender_phone: string | null;
  correlation_group_id: string | null;
  item_type: ItemType;
  text_content: string | null;
  image_path: string | null;
  image_hash: string | null;
  received_at: string;
  processed_at: string | null;
  status: ItemStatus;
}

interface SlipEntryRow {
  id: number;
  item_id: number;
  category_id: number;
  category_name: string;
  slip_ref: string | null;
  slip_date: string | null;
  raw_text: string;
  cost: number;
  needs_review: number;
  slip_printed_or_circled_total: number | null;
  created_at: string;
}

interface SlipEntryMetaRow extends SlipEntryRow {
  contact_id: number;
  contact_display_name: string;
  sender_phone: string | null;
  item_type: ItemType;
  text_content: string | null;
  image_path: string | null;
  received_at: string;
}

function toImageUrl(imagePath: string | null): string | null {
  if (!imagePath) {
    return null;
  }
  return `/uploads/${path.basename(imagePath)}`;
}

function mapSlipEntryRow(row: SlipEntryRow): SlipEntryRecord {
  return {
    id: row.id,
    item_id: row.item_id,
    category_id: row.category_id,
    category_name: row.category_name,
    slip_ref: row.slip_ref,
    slip_date: row.slip_date,
    raw_text: row.raw_text,
    cost: Number(row.cost),
    needs_review: row.needs_review === 1,
    slip_printed_or_circled_total:
      row.slip_printed_or_circled_total === null ? null : Number(row.slip_printed_or_circled_total),
    created_at: row.created_at
  };
}

function appendSlipDateCondition(
  conditions: string[],
  params: Array<string | number>,
  slipDate: string
): void {
  const trimmed = slipDate.trim();
  if (!trimmed) return;
  if (/^\d{1,2}$/.test(trimmed)) {
    const padded = trimmed.padStart(2, "0");
    conditions.push("(se.slip_date = ? OR se.slip_date LIKE ?)");
    params.push(trimmed, `%-${padded}`);
    return;
  }
  conditions.push("se.slip_date = ?");
  params.push(trimmed);
}

export class SqliteIngestedItemsRepository implements IngestedItemsRepository {
  constructor(private readonly db: Database) {}

  create(input: CreateIngestedItemInput): IngestedItem {
    const result = this.db
      .prepare(
        `INSERT INTO ingested_items (
          contact_id, whatsapp_message_id, sender_phone, correlation_group_id,
          item_type, text_content, image_path, image_hash, received_at, processed_at, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.contact_id,
        input.whatsapp_message_id,
        input.sender_phone,
        input.correlation_group_id,
        input.item_type,
        input.text_content,
        input.image_path,
        input.image_hash,
        input.received_at,
        input.processed_at,
        input.status
      );

    const created = this.findById(Number(result.lastInsertRowid));
    if (!created) {
      throw new Error("Failed to load newly created item.");
    }
    return created;
  }

  findById(id: number): IngestedItem | null {
    const row = this.db.query("SELECT * FROM ingested_items WHERE id = ?").get(id) as ItemRow | null;
    return row ?? null;
  }

  findByWhatsappMessageId(messageId: string): IngestedItem | null {
    const row = this.db
      .query("SELECT * FROM ingested_items WHERE whatsapp_message_id = ?")
      .get(messageId) as ItemRow | null;
    return row ?? null;
  }

  updateStatus(id: number, status: ItemStatus, processedAt: string | null): void {
    this.db
      .prepare("UPDATE ingested_items SET status = ?, processed_at = ? WHERE id = ?")
      .run(status, processedAt, id);
  }

  attachCategories(itemId: number, categoryIds: number[]): void {
    if (categoryIds.length === 0) {
      return;
    }

    const now = new Date().toISOString();
    const stmt = this.db.prepare(
      `INSERT OR IGNORE INTO item_categories (item_id, category_id, created_at)
       VALUES (?, ?, ?)`
    );
    const tx = this.db.transaction(() => {
      for (const categoryId of categoryIds) {
        stmt.run(itemId, categoryId, now);
      }
    });
    tx();
  }

  insertSlipEntries(entries: CreateSlipEntryInput[]): SlipEntryRecord[] {
    if (entries.length === 0) {
      return [];
    }

    const now = new Date().toISOString();
    const stmt = this.db.prepare(
      `INSERT INTO slip_entries (
        item_id, category_id, slip_ref, slip_date, raw_text, cost,
        needs_review, slip_printed_or_circled_total, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const insertedIds: number[] = [];
    const tx = this.db.transaction(() => {
      for (const entry of entries) {
        const result = stmt.run(
          entry.item_id,
          entry.category_id,
          entry.slip_ref,
          entry.slip_date,
          entry.raw_text,
          entry.cost,
          entry.needs_review ? 1 : 0,
          entry.slip_printed_or_circled_total,
          now
        );
        insertedIds.push(Number(result.lastInsertRowid));
      }
    });
    tx();

    const placeholders = insertedIds.map(() => "?").join(", ");
    const rows = this.db
      .query(
        `SELECT se.*, c.name AS category_name
         FROM slip_entries se
         INNER JOIN categories c ON c.id = se.category_id
         WHERE se.id IN (${placeholders})
         ORDER BY se.id ASC`
      )
      .all(...insertedIds) as SlipEntryRow[];

    return rows.map(mapSlipEntryRow);
  }

  findSlipEntryById(entryId: number): SlipEntryRecord | null {
    const row = this.db
      .query(
        `SELECT se.*, c.name AS category_name
         FROM slip_entries se
         INNER JOIN categories c ON c.id = se.category_id
         WHERE se.id = ?`
      )
      .get(entryId) as SlipEntryRow | null;
    return row ? mapSlipEntryRow(row) : null;
  }

  updateSlipEntry(entryId: number, input: UpdateSlipEntryInput): SlipEntryRecord | null {
    const existing = this.findSlipEntryById(entryId);
    if (!existing) {
      return null;
    }

    const nextRawText = input.raw_text !== undefined ? input.raw_text.trim() : existing.raw_text;
    const nextCategoryId = input.category_id !== undefined ? input.category_id : existing.category_id;
    const nextCost = input.cost !== undefined ? input.cost : existing.cost;
    const nextSlipRef = input.slip_ref !== undefined ? input.slip_ref : existing.slip_ref;
    const nextSlipDate = input.slip_date !== undefined ? input.slip_date : existing.slip_date;
    const nextNeedsReview =
      input.needs_review !== undefined ? (input.needs_review ? 1 : 0) : existing.needs_review ? 1 : 0;

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE slip_entries
           SET raw_text = ?, category_id = ?, cost = ?, slip_ref = ?, slip_date = ?, needs_review = ?
           WHERE id = ?`
        )
        .run(
          nextRawText,
          nextCategoryId,
          nextCost,
          nextSlipRef,
          nextSlipDate,
          nextNeedsReview,
          entryId
        );

      if (nextCategoryId !== existing.category_id) {
        this.db
          .prepare("DELETE FROM item_categories WHERE item_id = ?")
          .run(existing.item_id);

        const remainingCats = this.db
          .query("SELECT DISTINCT category_id FROM slip_entries WHERE item_id = ?")
          .all(existing.item_id) as Array<{ category_id: number }>;

        const now = new Date().toISOString();
        const insertCat = this.db.prepare(
          `INSERT OR IGNORE INTO item_categories (item_id, category_id, created_at)
           VALUES (?, ?, ?)`
        );
        for (const cat of remainingCats) {
          insertCat.run(existing.item_id, cat.category_id, now);
        }
      }
    });

    tx();
    return this.findSlipEntryById(entryId);
  }

  resolveSlipEntriesByItem(itemId: number, slipRef?: string | null): number {
    if (slipRef && slipRef.trim()) {
      const result = this.db
        .prepare(
          `UPDATE slip_entries
           SET needs_review = 0
           WHERE item_id = ? AND slip_ref = ? AND needs_review = 1`
        )
        .run(itemId, slipRef.trim());
      return Number(result.changes);
    }

    const result = this.db
      .prepare(
        `UPDATE slip_entries
         SET needs_review = 0
         WHERE item_id = ? AND needs_review = 1`
      )
      .run(itemId);
    return Number(result.changes);
  }

  getSlipEntriesForItem(itemId: number): SlipEntryRecord[] {
    const rows = this.db
      .query(
        `SELECT se.*, c.name AS category_name
         FROM slip_entries se
         INNER JOIN categories c ON c.id = se.category_id
         WHERE se.item_id = ?
         ORDER BY se.id ASC`
      )
      .all(itemId) as SlipEntryRow[];
    return rows.map(mapSlipEntryRow);
  }

  getCategoryNamesForItem(itemId: number): string[] {
    const rows = this.db
      .query(
        `SELECT c.name
         FROM item_categories ic
         INNER JOIN categories c ON c.id = ic.category_id
         WHERE ic.item_id = ?
         ORDER BY LOWER(c.name) ASC`
      )
      .all(itemId) as Array<{ name: string }>;
    return rows.map((row) => row.name);
  }

  countTotal(): number {
    const row = this.db.query("SELECT COUNT(*) as count FROM slip_entries").get() as { count: number };
    return row.count;
  }

  countSince(isoTimestamp: string): number {
    const row = this.db
      .query(
        `SELECT COUNT(*) as count
         FROM slip_entries se
         INNER JOIN ingested_items i ON i.id = se.item_id
         WHERE i.received_at >= ?`
      )
      .get(isoTimestamp) as { count: number };
    return row.count;
  }

  listEntriesByCategoryId(categoryId: number, filter: CategoryItemsFilter): SlipEntryWithItemMeta[] {
    const conditions: string[] = ["se.category_id = ?"];
    const params: Array<string | number> = [categoryId];

    if (filter.start_date) {
      conditions.push("i.received_at >= ?");
      params.push(filter.start_date);
    }
    if (filter.end_date) {
      conditions.push("i.received_at <= ?");
      params.push(filter.end_date);
    }
    if (filter.contact_id !== undefined) {
      conditions.push("i.contact_id = ?");
      params.push(filter.contact_id);
    }
    if (filter.slip_date) {
      appendSlipDateCondition(conditions, params, filter.slip_date);
    }
    if (filter.needs_review === true) {
      conditions.push("se.needs_review = 1");
    }

    const sql = `
      SELECT
        se.*,
        c.name AS category_name,
        i.contact_id,
        i.sender_phone,
        i.item_type,
        i.text_content,
        i.image_path,
        i.received_at,
        ac.display_name AS contact_display_name
      FROM slip_entries se
      INNER JOIN categories c ON c.id = se.category_id
      INNER JOIN ingested_items i ON i.id = se.item_id
      INNER JOIN allowed_contacts ac ON ac.id = i.contact_id
      WHERE ${conditions.join(" AND ")}
      ORDER BY i.received_at DESC, se.id DESC
    `;

    const rows = this.db.query(sql).all(...params) as SlipEntryMetaRow[];
    return rows.map((row) => ({
      ...mapSlipEntryRow(row),
      contact_id: row.contact_id,
      contact_display_name: row.contact_display_name,
      sender_phone: row.sender_phone,
      item_type: row.item_type,
      text_content: row.text_content,
      image_url: toImageUrl(row.image_path),
      received_at: row.received_at,
      categories: this.getCategoryNamesForItem(row.item_id)
    }));
  }
}
