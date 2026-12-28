import type { Database } from "bun:sqlite";
import type { ImageCacheRepository } from "../interfaces";
import type { ImageCacheEntry } from "../../types/models";

interface CacheRow {
  sha256_hash: string;
  assigned_categories: string;
  created_at: string;
}

export class SqliteImageCacheRepository implements ImageCacheRepository {
  constructor(private readonly db: Database) {}

  findByHash(sha256Hash: string): ImageCacheEntry | null {
    const row = this.db
      .query("SELECT * FROM image_classification_cache WHERE sha256_hash = ?")
      .get(sha256Hash) as CacheRow | null;
    if (!row) {
      return null;
    }

    let parsed: string[] = [];
    try {
      const candidate = JSON.parse(row.assigned_categories);
      if (Array.isArray(candidate)) {
        parsed = candidate.filter((entry): entry is string => typeof entry === "string");
      }
    } catch {
      parsed = [];
    }

    return {
      sha256_hash: row.sha256_hash,
      assigned_categories: parsed,
      created_at: row.created_at
    };
  }

  upsert(sha256Hash: string, assignedCategories: string[]): ImageCacheEntry {
    const now = new Date().toISOString();
    const serialized = JSON.stringify(assignedCategories);

    this.db
      .prepare(
        `INSERT INTO image_classification_cache (sha256_hash, assigned_categories, created_at)
         VALUES (?, ?, ?)
         ON CONFLICT(sha256_hash) DO UPDATE SET
           assigned_categories = excluded.assigned_categories,
           created_at = excluded.created_at`
      )
      .run(sha256Hash, serialized, now);

    return {
      sha256_hash: sha256Hash,
      assigned_categories: assignedCategories,
      created_at: now
    };
  }
}
