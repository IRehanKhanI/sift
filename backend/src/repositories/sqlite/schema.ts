import type { Database } from "bun:sqlite";

const SEED_CATEGORIES = [
  {
    name: "Receipts & Invoices",
    description: "Payment confirmations, bills, invoices, tax receipts, or bank transfer slips."
  },
  {
    name: "Orders & Shipments",
    description: "Purchase orders, delivery confirmations, tracking numbers, or dispatch photos."
  },
  {
    name: "Documents & IDs",
    description: "Contracts, forms, certificates, government IDs, or printed paperwork."
  },
  {
    name: "Urgent Action",
    description: "Messages or images requesting immediate follow-up, approval, or time-sensitive response."
  }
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
  `);

  ensureColumn(db, "ingested_items", "whatsapp_message_id", "TEXT");
  ensureColumn(db, "ingested_items", "sender_phone", "TEXT");
  ensureColumn(db, "ingested_items", "correlation_group_id", "TEXT");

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
  `);

  const row = db.query("SELECT COUNT(*) as count FROM categories").get() as { count: number };
  if (row.count === 0) {
    const insert = db.prepare(
      "INSERT INTO categories (name, description, is_active, created_at) VALUES (?, ?, 1, ?)"
    );
    const now = new Date().toISOString();
    const tx = db.transaction(() => {
      for (const category of SEED_CATEGORIES) {
        insert.run(category.name, category.description, now);
      }
    });
    tx();
  }
}
