import path from "node:path";
import type { Database } from "bun:sqlite";
import type { IngestedItemsRepository } from "../interfaces";
import type {
  CategoryItemsFilter,
  CreateIngestedItemInput,
  IngestedItem,
  IngestedItemWithMeta,
  ItemStatus,
  ItemType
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

interface ItemMetaRow extends ItemRow {
  contact_display_name: string;
  contact_whatsapp_name: string;
}

function toImageUrl(imagePath: string | null): string | null {
  if (!imagePath) {
    return null;
  }
  return `/uploads/${path.basename(imagePath)}`;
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
    const row = this.db.query("SELECT COUNT(*) as count FROM ingested_items").get() as { count: number };
    return row.count;
  }

  countSince(isoTimestamp: string): number {
    const row = this.db
      .query("SELECT COUNT(*) as count FROM ingested_items WHERE received_at >= ?")
      .get(isoTimestamp) as { count: number };
    return row.count;
  }

  listByCategoryId(categoryId: number, filter: CategoryItemsFilter): IngestedItemWithMeta[] {
    const conditions: string[] = ["ic.category_id = ?"];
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

    const sql = `
      SELECT
        i.*,
        ac.display_name AS contact_display_name,
        ac.whatsapp_match_name AS contact_whatsapp_name
      FROM ingested_items i
      INNER JOIN item_categories ic ON ic.item_id = i.id
      INNER JOIN allowed_contacts ac ON ac.id = i.contact_id
      WHERE ${conditions.join(" AND ")}
      ORDER BY i.received_at DESC, i.id DESC
    `;

    const rows = this.db.query(sql).all(...params) as ItemMetaRow[];
    return rows.map((row) => ({
      id: row.id,
      contact_id: row.contact_id,
      whatsapp_message_id: row.whatsapp_message_id,
      sender_phone: row.sender_phone,
      correlation_group_id: row.correlation_group_id,
      item_type: row.item_type,
      text_content: row.text_content,
      image_path: row.image_path,
      image_hash: row.image_hash,
      received_at: row.received_at,
      processed_at: row.processed_at,
      status: row.status,
      contact_display_name: row.contact_display_name,
      contact_whatsapp_name: row.contact_whatsapp_name,
      image_url: toImageUrl(row.image_path),
      categories: this.getCategoryNamesForItem(row.id)
    }));
  }
}
