import path from "node:path";
import type { Database } from "bun:sqlite";
import type { ReportsRepository } from "../interfaces";
import type {
  CategoryCountRow,
  InAllCategoriesFilter,
  IngestedItemWithMeta,
  ItemStatus,
  ItemType,
  ReportFilter,
  ReportGrandTotal,
  SlipEntryRecord
} from "../../types/models";

interface CountRow {
  category_id: number;
  category_name: string;
  category_description: string;
  entry_count: number;
  total_cost: number;
  needs_review_count: number;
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

function toImageUrl(imagePath: string | null): string | null {
  if (!imagePath) {
    return null;
  }
  return `/uploads/${path.basename(imagePath)}`;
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

export class SqliteReportsRepository implements ReportsRepository {
  constructor(private readonly db: Database) {}

  getActiveCategoryCount(): number {
    const row = this.db
      .query("SELECT COUNT(*) as count FROM categories WHERE is_active = 1")
      .get() as { count: number };
    return row.count;
  }

  getCategoryCounts(filter: ReportFilter): {
    counts: CategoryCountRow[];
    grand_total: ReportGrandTotal;
  } {
    const entryConditions: string[] = [];
    const params: Array<string | number> = [];

    if (filter.start_date) {
      entryConditions.push("i.received_at >= ?");
      params.push(filter.start_date);
    }
    if (filter.end_date) {
      entryConditions.push("i.received_at <= ?");
      params.push(filter.end_date);
    }
    if (filter.contact_id !== undefined) {
      entryConditions.push("i.contact_id = ?");
      params.push(filter.contact_id);
    }
    if (filter.slip_date) {
      appendSlipDateCondition(entryConditions, params, filter.slip_date);
    }
    if (filter.needs_review === true) {
      entryConditions.push("se.needs_review = 1");
    }

    const filteredJoin =
      entryConditions.length > 0
        ? `LEFT JOIN (
             SELECT se.category_id, se.id, se.cost, se.needs_review
             FROM slip_entries se
             INNER JOIN ingested_items i ON i.id = se.item_id
             WHERE ${entryConditions.join(" AND ")}
           ) matched ON matched.category_id = c.id`
        : `LEFT JOIN slip_entries matched ON matched.category_id = c.id`;

    const sql = `
      SELECT
        c.id AS category_id,
        c.name AS category_name,
        c.description AS category_description,
        COUNT(matched.id) AS entry_count,
        COALESCE(SUM(matched.cost), 0) AS total_cost,
        COALESCE(SUM(CASE WHEN matched.needs_review = 1 THEN 1 ELSE 0 END), 0) AS needs_review_count
      FROM categories c
      ${filteredJoin}
      WHERE c.is_active = 1
      GROUP BY c.id, c.name, c.description
      ORDER BY c.id ASC
    `;

    const rows = this.db.query(sql).all(...params) as CountRow[];
    const counts = rows.map((row) => ({
      category_id: row.category_id,
      category_name: row.category_name,
      category_description: row.category_description,
      entry_count: Number(row.entry_count),
      total_cost: Number(row.total_cost),
      needs_review_count: Number(row.needs_review_count)
    }));

    const grand_total = counts.reduce<ReportGrandTotal>(
      (acc, row) => ({
        entry_count: acc.entry_count + row.entry_count,
        total_cost: acc.total_cost + row.total_cost,
        needs_review_count: acc.needs_review_count + row.needs_review_count
      }),
      { entry_count: 0, total_cost: 0, needs_review_count: 0 }
    );

    return { counts, grand_total };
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

    params.push(activeCount);

    const sql = `
      SELECT
        i.*,
        ac.display_name AS contact_display_name,
        ac.whatsapp_match_name AS contact_whatsapp_name
      FROM ingested_items i
      INNER JOIN allowed_contacts ac ON ac.id = i.contact_id
      INNER JOIN slip_entries se ON se.item_id = i.id
      INNER JOIN categories c ON c.id = se.category_id
      WHERE ${conditions.join(" AND ")}
      GROUP BY i.id
      HAVING COUNT(DISTINCT se.category_id) = ?
      ORDER BY i.received_at DESC, i.id DESC
    `;

    const rows = this.db.query(sql).all(...params) as ItemMetaRow[];
    return this.hydrateItemRows(rows);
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
    if (filter.slip_date || filter.needs_review === true) {
      const subConds: string[] = ["se.item_id = i.id"];
      if (filter.slip_date) {
        appendSlipDateCondition(subConds, params, filter.slip_date);
      }
      if (filter.needs_review === true) {
        subConds.push("se.needs_review = 1");
      }
      conditions.push(`EXISTS (SELECT 1 FROM slip_entries se WHERE ${subConds.join(" AND ")})`);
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
    return this.hydrateItemRows(rows);
  }

  listSlipDates(): string[] {
    const rows = this.db
      .query(
        `SELECT DISTINCT slip_date
         FROM slip_entries
         WHERE slip_date IS NOT NULL AND TRIM(slip_date) != ''
         ORDER BY slip_date DESC
         LIMIT 31`
      )
      .all() as Array<{ slip_date: string }>;
    return rows.map((row) => row.slip_date);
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
      if (item.slip_ref?.toLowerCase().includes(trimmed)) return true;
      if (item.slip_date?.toLowerCase().includes(trimmed)) return true;
      if (item.raw_text?.toLowerCase().includes(trimmed)) return true;
      if (item.categories.some((cat) => cat.toLowerCase().includes(trimmed))) return true;
      if (
        item.entries.some(
          (entry) =>
            entry.raw_text.toLowerCase().includes(trimmed) ||
            entry.slip_ref?.toLowerCase().includes(trimmed) ||
            entry.slip_date?.toLowerCase().includes(trimmed) ||
            String(entry.cost).includes(trimmed)
        )
      ) {
        return true;
      }
      return false;
    });
  }

  private hydrateItemRows(rows: ItemMetaRow[]): IngestedItemWithMeta[] {
    const categoryQuery = this.db.query(
      `SELECT c.name
       FROM item_categories ic
       INNER JOIN categories c ON c.id = ic.category_id
       WHERE ic.item_id = ?
       ORDER BY LOWER(c.name) ASC`
    );

    const entryQuery = this.db.query(
      `SELECT se.*, c.name AS category_name
       FROM slip_entries se
       INNER JOIN categories c ON c.id = se.category_id
       WHERE se.item_id = ?
       ORDER BY se.id ASC`
    );

    return rows.map((row) => {
      const catRows = categoryQuery.all(row.id) as Array<{ name: string }>;
      const entryRows = entryQuery.all(row.id) as SlipEntryRow[];
      const entries = entryRows.map(mapSlipEntryRow);
      const totalCost = entries.reduce((sum, entry) => sum + entry.cost, 0);
      const needsReview = entries.some((entry) => entry.needs_review);
      const slipRefs = Array.from(
        new Set(entries.map((entry) => entry.slip_ref).filter((ref): ref is string => Boolean(ref)))
      );
      const slipDates = Array.from(
        new Set(entries.map((entry) => entry.slip_date).filter((d): d is string => Boolean(d)))
      );
      const rawPreview =
        entries.length > 0
          ? entries
              .slice(0, 4)
              .map((entry) => `${entry.raw_text} - ${entry.cost}`)
              .join(", ")
          : null;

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
        categories: catRows.map((entry) => entry.name),
        raw_text: rawPreview,
        slip_ref: slipRefs.length > 0 ? slipRefs.join(", ") : null,
        slip_date: slipDates.length > 0 ? slipDates.join(", ") : null,
        cost: totalCost,
        needs_review: needsReview,
        entry_count: entries.length,
        entries
      };
    });
  }
}
