import type { Database } from "bun:sqlite";

export const DEFAULT_SLIP_CATEGORIES = [
  {
    name: "Single Digit",
    description: "Single digit entries (0-9), e.g., 1x, x1, 5x."
  },
  {
    name: "Double Digit",
    description: "Two-digit entries (00-99), e.g., 57, 89, 00."
  },
  {
    name: "Triple Digit",
    description: "Three-digit entries (000-999), e.g., 449x, 478x, 119x."
  },
  {
    name: "Triple into Single",
    description: "Triple digit multiplied by a single digit, e.g., 478x6, 237x6, 190x0, 790x6."
  },
  {
    name: "Unclear / Needs Review",
    description: "Fallback for ambiguous shorthand that cannot be safely categorized, e.g., X X - 100."
  }
] as const;

const LEGACY_PLACEHOLDER_NAMES = [
  "Receipts & Invoices",
  "Orders & Shipments",
  "Documents & IDs",
  "Urgent Action"
];

function ensureColumn(db: Database, table: string, column: string, definition: string): void {
  const columns = db.query(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  const exists = columns.some((entry) => entry.name === column);
  if (!exists) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function initializeSchema(db: Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS allowed_contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      display_name TEXT NOT NULL,
      whatsapp_match_name TEXT NOT NULL DEFAULT '',
      phone_number TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS whatsapp_contacts (
      jid TEXT PRIMARY KEY,
      phone_number TEXT NOT NULL,
      name TEXT,
      notify_name TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      description TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS image_classification_cache (
      sha256_hash TEXT PRIMARY KEY,
      assigned_categories TEXT NOT NULL,
      parsed_payload TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ingested_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      contact_id INTEGER NOT NULL,
      whatsapp_message_id TEXT UNIQUE,
      sender_phone TEXT,
      correlation_group_id TEXT,
      item_type TEXT NOT NULL CHECK (item_type IN ('image', 'text', 'image_with_caption')),
      text_content TEXT,
      image_path TEXT,
      image_hash TEXT,
      received_at TEXT NOT NULL,
      processed_at TEXT,
      status TEXT NOT NULL CHECK (status IN ('pending', 'processing', 'done', 'failed')),
      FOREIGN KEY (contact_id) REFERENCES allowed_contacts (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS item_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL,
      category_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE (item_id, category_id),
      FOREIGN KEY (item_id) REFERENCES ingested_items (id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS slip_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL,
      category_id INTEGER NOT NULL,
      slip_ref TEXT,
      slip_date TEXT,
      raw_text TEXT NOT NULL,
      cost REAL NOT NULL DEFAULT 0,
      needs_review INTEGER NOT NULL DEFAULT 0,
      slip_printed_or_circled_total REAL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (item_id) REFERENCES ingested_items (id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE CASCADE
    );
  `);

  ensureColumn(db, "ingested_items", "whatsapp_message_id", "TEXT");
  ensureColumn(db, "ingested_items", "sender_phone", "TEXT");
  ensureColumn(db, "ingested_items", "correlation_group_id", "TEXT");
  ensureColumn(db, "image_classification_cache", "parsed_payload", "TEXT");

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_ingested_items_wa_msg_id
      ON ingested_items (whatsapp_message_id)
      WHERE whatsapp_message_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_ingested_items_received_at ON ingested_items (received_at);
    CREATE INDEX IF NOT EXISTS idx_ingested_items_contact_id ON ingested_items (contact_id);
    CREATE INDEX IF NOT EXISTS idx_ingested_items_image_hash ON ingested_items (image_hash);
    CREATE INDEX IF NOT EXISTS idx_ingested_items_corr_group ON ingested_items (correlation_group_id);
    CREATE INDEX IF NOT EXISTS idx_item_categories_item_id ON item_categories (item_id);
    CREATE INDEX IF NOT EXISTS idx_item_categories_category_id ON item_categories (category_id);
    CREATE INDEX IF NOT EXISTS idx_slip_entries_item_id ON slip_entries (item_id);
    CREATE INDEX IF NOT EXISTS idx_slip_entries_category_id ON slip_entries (category_id);
    CREATE INDEX IF NOT EXISTS idx_slip_entries_slip_date ON slip_entries (slip_date);
    CREATE INDEX IF NOT EXISTS idx_slip_entries_needs_review ON slip_entries (needs_review);
    CREATE INDEX IF NOT EXISTS idx_whatsapp_contacts_phone ON whatsapp_contacts (phone_number);
  `);

  const now = new Date().toISOString();
  const findCategory = db.prepare("SELECT id FROM categories WHERE LOWER(name) = LOWER(?)");
  const insertCategory = db.prepare(
    "INSERT INTO categories (name, description, is_active, created_at) VALUES (?, ?, 1, ?)"
  );
  const activateLegacyCleanup = db.prepare(
    `DELETE FROM categories
     WHERE LOWER(name) = LOWER(?)
       AND NOT EXISTS (SELECT 1 FROM item_categories ic WHERE ic.category_id = categories.id)
       AND NOT EXISTS (SELECT 1 FROM slip_entries se WHERE se.category_id = categories.id)`
  );

  const tx = db.transaction(() => {
    for (const legacyName of LEGACY_PLACEHOLDER_NAMES) {
      activateLegacyCleanup.run(legacyName);
    }

    for (const category of DEFAULT_SLIP_CATEGORIES) {
      const existing = findCategory.get(category.name) as { id: number } | null;
      if (!existing) {
        insertCategory.run(category.name, category.description, now);
      }
    }
  });
  tx();
}
