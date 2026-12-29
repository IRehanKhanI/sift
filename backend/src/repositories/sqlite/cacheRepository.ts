import type { Database } from "bun:sqlite";
import type { ImageCacheRepository } from "../interfaces";
import type { ImageCacheEntry, SlipParseResult } from "../../types/models";

interface CacheRow {
  sha256_hash: string;
  assigned_categories: string;
  parsed_payload: string | null;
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

    let parsedCategories: string[] = [];
    try {
      const candidate = JSON.parse(row.assigned_categories);
      if (Array.isArray(candidate)) {
        parsedCategories = candidate.filter((entry): entry is string => typeof entry === "string");
      }
    } catch {
      parsedCategories = [];
    }

    let parsedPayload: SlipParseResult | null = null;
    if (row.parsed_payload) {
      try {
        const candidate = JSON.parse(row.parsed_payload) as SlipParseResult;
        if (candidate && Array.isArray(candidate.slips)) {
          parsedPayload = candidate;
        }
      } catch {
        parsedPayload = null;
      }
    }

    return {
      sha256_hash: row.sha256_hash,
      assigned_categories: parsedCategories,
      parsed_payload: parsedPayload,
      created_at: row.created_at
    };
  }

  upsert(
    sha256Hash: string,
    assignedCategories: string[],
    parsedPayload: SlipParseResult
  ): ImageCacheEntry {
    const now = new Date().toISOString();
    const serializedCategories = JSON.stringify(assignedCategories);
    const serializedPayload = JSON.stringify(parsedPayload);

    this.db
      .prepare(
        `INSERT INTO image_classification_cache (sha256_hash, assigned_categories, parsed_payload, created_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(sha256_hash) DO UPDATE SET
           assigned_categories = excluded.assigned_categories,
           parsed_payload = excluded.parsed_payload,
           created_at = excluded.created_at`
      )
      .run(sha256Hash, serializedCategories, serializedPayload, now);

    return {
      sha256_hash: sha256Hash,
      assigned_categories: assignedCategories,
      parsed_payload: parsedPayload,
      created_at: now
    };
  }
}
