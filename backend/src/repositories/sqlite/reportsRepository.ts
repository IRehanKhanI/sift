import path from "node:path";
import type { Database } from "bun:sqlite";
import type { ReportsRepository } from "../interfaces";
import type {
  CategoryCountRow,
  InAllCategoriesFilter,
  IngestedItemWithMeta,
  ItemStatus,
  ItemType,
  ReportFilter
} from "../../types/models";

interface CountRow {
  category_id: number;
  category_name: string;
  category_description: string;
  count: number;
}

interface ItemMetaRow {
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
  contact_display_name: string;
  contact_whatsapp_name: string;
}

function toImageUrl(imagePath: string | null): string | null {
  if (!imagePath) {
    return null;
  }
  return `/uploads/${path.basename(imagePath)}`;
}

export class SqliteReportsRepository implements ReportsRepository {
  constructor(private readonly db: Database) {}

  getActiveCategoryCount(): number {
    const row = this.db
      .query("SELECT COUNT(*) as count FROM categories WHERE is_active = 1")
      .get() as { count: number };
    return row.count;
  }

  getCategoryCounts(filter: ReportFilter): CategoryCountRow[] {
    const itemConditions: string[] = [];
    const params: Array<string | number> = [];

    if (filter.start_date) {
      itemConditions.push("i.received_at >= ?");
      params.push(filter.start_date);
    }
    if (filter.end_date) {
      itemConditions.push("i.received_at <= ?");
      params.push(filter.end_date);
    }
    if (filter.contact_id !== undefined) {
      itemConditions.push("i.contact_id = ?");
      params.push(filter.contact_id);
    }

    const whereJoin =
      itemConditions.length > 0
        ? `LEFT JOIN (
             SELECT ic.category_id, ic.item_id
             FROM item_categories ic
             INNER JOIN ingested_items i ON i.id = ic.item_id
             WHERE ${itemConditions.join(" AND ")}
           ) matched ON matched.category_id = c.id`
        : `LEFT JOIN item_categories matched ON matched.category_id = c.id`;

    const sql = `
      SELECT
        c.id AS category_id,
        c.name AS category_name,
        c.description AS category_description,
        COUNT(matched.item_id) AS count
      FROM categories c
      ${whereJoin}
      WHERE c.is_active = 1
      GROUP BY c.id, c.name, c.description
      ORDER BY LOWER(c.name) ASC, c.id ASC
    `;

    const rows = this.db.query(sql).all(...params) as CountRow[];
    return rows.map((row) => ({
      category_id: row.category_id,
      category_name: row.category_name,
      category_description: row.category_description,
      count: Number(row.count)
    }));
  }

  getItemsInAllCategories(filter: InAllCategoriesFilter): IngestedItemWithMeta[] {
    const activeCount = this.getActiveCategoryCount();
    if (activeCount === 0) {
      return [];
    }

    const conditions: string[] = ["c.is_active = 1"];
    const params: Array<string | number> = [];

    if (filter.start_date) {
      conditions.push("i.received_at >= ?");
      params.push(filter.start_date);
    }
    if (filter.end_date) {
      conditions.push("i.received_at <= ?");
      params.push(filter.end_date);
    }

    params.push(activeCount);

    const sql = `
      SELECT
        i.*,
        ac.display_name AS contact_display_name,
        ac.whatsapp_match_name AS contact_whatsapp_name
      FROM ingested_items i
      INNER JOIN allowed_contacts ac ON ac.id = i.contact_id
      INNER JOIN item_categories ic ON ic.item_id = i.id
      INNER JOIN categories c ON c.id = ic.category_id
      WHERE ${conditions.join(" AND ")}
      GROUP BY i.id
      HAVING COUNT(DISTINCT ic.category_id) = ?
      ORDER BY i.received_at DESC, i.id DESC
    `;

    const rows = this.db.query(sql).all(...params) as ItemMetaRow[];
    const categoryQuery = this.db.query(
      `SELECT c.name
       FROM item_categories ic
       INNER JOIN categories c ON c.id = ic.category_id
       WHERE ic.item_id = ? AND c.is_active = 1
       ORDER BY LOWER(c.name) ASC`
    );

    return rows.map((row) => {
      const catRows = categoryQuery.all(row.id) as Array<{ name: string }>;
      return {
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
        categories: catRows.map((entry) => entry.name)
      };
    });
  }

  listAllItems(filter: ReportFilter): IngestedItemWithMeta[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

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

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const sql = `
      SELECT
        i.*,
        ac.display_name AS contact_display_name,
        ac.whatsapp_match_name AS contact_whatsapp_name
      FROM ingested_items i
      INNER JOIN allowed_contacts ac ON ac.id = i.contact_id
      ${whereClause}
      ORDER BY i.received_at DESC, i.id DESC
    `;

    const rows = this.db.query(sql).all(...params) as ItemMetaRow[];
    const categoryQuery = this.db.query(
      `SELECT c.name
       FROM item_categories ic
       INNER JOIN categories c ON c.id = ic.category_id
       WHERE ic.item_id = ?
       ORDER BY LOWER(c.name) ASC`
    );

    return rows.map((row) => {
      const catRows = categoryQuery.all(row.id) as Array<{ name: string }>;
      return {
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
        categories: catRows.map((entry) => entry.name)
      };
    });
  }

  searchItems(query: string, filter: ReportFilter): IngestedItemWithMeta[] {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      return [];
    }
    const items = this.listAllItems(filter);
    return items.filter((item) => {
      if (item.text_content?.toLowerCase().includes(trimmed)) return true;
      if (item.contact_display_name.toLowerCase().includes(trimmed)) return true;
      if (item.sender_phone?.toLowerCase().includes(trimmed)) return true;
      if (item.categories.some((cat) => cat.toLowerCase().includes(trimmed))) return true;
      return false;
    });
  }
}
