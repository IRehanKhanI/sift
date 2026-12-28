import type { Database } from "bun:sqlite";
import type { CategoriesRepository } from "../interfaces";
import type { Category, CreateCategoryInput, UpdateCategoryInput } from "../../types/models";

interface CategoryRow {
  id: number;
  name: string;
  description: string;
  is_active: number;
  created_at: string;
}

function mapRow(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    is_active: row.is_active === 1,
    created_at: row.created_at
  };
}

export class SqliteCategoriesRepository implements CategoriesRepository {
  constructor(private readonly db: Database) {}

  list(): Category[] {
    const rows = this.db
      .query("SELECT * FROM categories ORDER BY is_active DESC, LOWER(name) ASC, id ASC")
      .all() as CategoryRow[];
    return rows.map(mapRow);
  }

  listActive(): Category[] {
    const rows = this.db
      .query("SELECT * FROM categories WHERE is_active = 1 ORDER BY LOWER(name) ASC, id ASC")
      .all() as CategoryRow[];
    return rows.map(mapRow);
  }

  findById(id: number): Category | null {
    const row = this.db.query("SELECT * FROM categories WHERE id = ?").get(id) as CategoryRow | null;
    return row ? mapRow(row) : null;
  }

  findByName(name: string): Category | null {
    const row = this.db
      .query("SELECT * FROM categories WHERE LOWER(name) = LOWER(?)")
      .get(name.trim()) as CategoryRow | null;
    return row ? mapRow(row) : null;
  }

  create(input: CreateCategoryInput): Category {
    const now = new Date().toISOString();
    const isActive = input.is_active === false ? 0 : 1;
    const description = input.description?.trim() ?? "";

    const result = this.db
      .prepare(
        `INSERT INTO categories (name, description, is_active, created_at)
         VALUES (?, ?, ?, ?)`
      )
      .run(input.name.trim(), description, isActive, now);

    const created = this.findById(Number(result.lastInsertRowid));
    if (!created) {
      throw new Error("Failed to load newly created category.");
    }
    return created;
  }

  update(id: number, input: UpdateCategoryInput): Category | null {
    const existing = this.findById(id);
    if (!existing) {
      return null;
    }

    const name = input.name !== undefined ? input.name.trim() : existing.name;
    const description = input.description !== undefined ? input.description.trim() : existing.description;
    const isActive = input.is_active !== undefined ? (input.is_active ? 1 : 0) : existing.is_active ? 1 : 0;

    this.db
      .prepare(
        `UPDATE categories
         SET name = ?, description = ?, is_active = ?
         WHERE id = ?`
      )
      .run(name, description, isActive, id);

    return this.findById(id);
  }

  delete(id: number): boolean {
    const result = this.db.prepare("DELETE FROM categories WHERE id = ?").run(id);
    return result.changes > 0;
  }
}
