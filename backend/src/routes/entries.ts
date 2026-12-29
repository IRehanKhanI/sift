import { Router } from "express";
import { z } from "zod";
import type { AppRepositories } from "../repositories/interfaces";

const updateEntrySchema = z.object({
  raw_text: z.string().trim().min(1).max(300).optional(),
  category_id: z.number().int().positive().optional(),
  cost: z.number().finite().min(0).optional(),
  slip_ref: z.string().trim().max(100).nullable().optional(),
  slip_date: z.string().trim().max(40).nullable().optional(),
  needs_review: z.boolean().optional()
});

const resolveItemSchema = z.object({
  slip_ref: z.string().trim().max(100).nullable().optional()
});

export function createEntriesRouter(repos: AppRepositories): Router {
  const router = Router();

  router.patch("/:id", (req, res, next) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(id) || id <= 0) {
        res.status(400).json({ error: "bad_request", message: "Invalid entry id." });
        return;
      }

      const payload = updateEntrySchema.parse(req.body);
      if (payload.category_id !== undefined) {
        const category = repos.categories.findById(payload.category_id);
        if (!category) {
          res.status(404).json({ error: "not_found", message: "Category not found." });
          return;
        }
      }

      const updated = repos.items.updateSlipEntry(id, payload);
      if (!updated) {
        res.status(404).json({ error: "not_found", message: "Entry not found." });
        return;
      }

      res.json({ entry: updated });
    } catch (error) {
      next(error);
    }
  });

  router.post("/resolve-item/:itemId", (req, res, next) => {
    try {
      const itemId = Number.parseInt(req.params.itemId, 10);
      if (!Number.isFinite(itemId) || itemId <= 0) {
        res.status(400).json({ error: "bad_request", message: "Invalid item id." });
        return;
      }

      const item = repos.items.findById(itemId);
      if (!item) {
        res.status(404).json({ error: "not_found", message: "Item not found." });
        return;
      }

      const payload = resolveItemSchema.parse(req.body ?? {});
      const resolvedCount = repos.items.resolveSlipEntriesByItem(itemId, payload.slip_ref);
      res.json({ item_id: itemId, resolved_count: resolvedCount });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
