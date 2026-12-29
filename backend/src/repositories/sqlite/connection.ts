import fs from "node:fs";
import path from "node:path";
import { Database } from "bun:sqlite";
import type { AppRepositories } from "../interfaces";
import { initializeSchema } from "./schema";
import { SqliteContactsRepository } from "./contactsRepository";
import { SqliteCategoriesRepository } from "./categoriesRepository";
import { SqliteImageCacheRepository } from "./cacheRepository";
import { SqliteIngestedItemsRepository } from "./itemsRepository";
import { SqliteReportsRepository } from "./reportsRepository";
import { SqliteWhatsAppContactsRepository } from "./whatsappContactsRepository";

export function createSqliteRepositories(dbPath: string): AppRepositories {
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new Database(dbPath, { create: true });
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  initializeSchema(db);

  return {
    contacts: new SqliteContactsRepository(db),
    whatsappContacts: new SqliteWhatsAppContactsRepository(db),
    categories: new SqliteCategoriesRepository(db),
    imageCache: new SqliteImageCacheRepository(db),
    items: new SqliteIngestedItemsRepository(db),
    reports: new SqliteReportsRepository(db),
    close: () => db.close()
  };
}
