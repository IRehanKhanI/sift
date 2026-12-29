import { Router } from "express";
import { z } from "zod";
import type { AppRepositories } from "../repositories/interfaces";

const createCategorySchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(400).optional(),
  is_active: z.boolean().optional()
});

const updateCategorySchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(400).optional(),
  is_active: z.boolean().optional()
});

function parseOptionalInt(value: unknown): number | undefined {
  if (typeof value !== "string" || !value.trim()) {
    return undefined;
  }
  const num = Number.parseInt(value, 10);
  return Number.isFinite(num) && num > 0 ? num : undefined;
}

function parseOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) {
    return undefined;
  }
  return value.trim();
}

function parseOptionalBoolean(value: unknown): boolean | undefined {
  if (value === "true" || value === "1") return true;
  if (value === "false" || value === "0") return false;
  return undefined;
}

export function createCategoriesRouter(repos: AppRepositories): Router {
  const router = Router();

  router.get("/", (_req, res) => {
    res.json({ categories: repos.categories.list() });
  });

  router.post("/", (req, res, next) => {
    try {
      const payload = createCategorySchema.parse(req.body);
      const category = repos.categories.create(payload);
      res.status(201).json({ category });
    } catch (error) {
      next(error);
    }
  });

  router.patch("/:id", (req, res, next) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(id) || id <= 0) {
        res.status(400).json({ error: "invalid_id", message: "Category ID must be a positive integer." });
        return;
      }
      const payload = updateCategorySchema.parse(req.body);
      const updated = repos.categories.update(id, payload);
      if (!updated) {
        res.status(404).json({ error: "not_found", message: "Category not found." });
        return;
      }
      res.json({ category: updated });
    } catch (error) {
      next(error);
    }
  });

  router.delete("/:id", (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: "invalid_id", message: "Category ID must be a positive integer." });
      return;
    }
    const deleted = repos.categories.delete(id);
    if (!deleted) {
      res.status(404).json({ error: "not_found", message: "Category not found." });
      return;
    }
    res.status(204).send();
  });

  router.get("/:id/items", (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: "invalid_id", message: "Category ID must be a positive integer." });
      return;
    }

    const category = repos.categories.findById(id);
    if (!category) {
      res.status(404).json({ error: "not_found", message: "Category not found." });
      return;
    }

    const items = repos.items.listEntriesByCategoryId(id, {
      start_date: parseOptionalString(req.query.start_date),
      end_date: parseOptionalString(req.query.end_date),
      contact_id: parseOptionalInt(req.query.contact_id),
      slip_date: parseOptionalString(req.query.slip_date),
      needs_review: parseOptionalBoolean(req.query.needs_review)
    });

    const totalCost = items.reduce((sum, entry) => sum + entry.cost, 0);

    res.json({
      category,
      count: items.length,
      total_cost: totalCost,
      items
    });
  });

  return router;
}
