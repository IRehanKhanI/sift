import { Router } from "express";
import { z } from "zod";
import type { AppRepositories } from "../repositories/interfaces";
import { normalizePhoneNumber } from "../types/models";

const createContactSchema = z.object({
  display_name: z.string().trim().min(1).max(120),
  phone_number: z
    .string()
    .trim()
    .min(5)
    .max(40)
    .refine((value) => normalizePhoneNumber(value).length >= 5, {
      message: "Phone number must include digits."
    }),
  whatsapp_match_name: z.string().trim().max(120).optional(),
  is_active: z.boolean().optional()
});

const updateContactSchema = z.object({
  display_name: z.string().trim().min(1).max(120).optional(),
  phone_number: z
    .string()
    .trim()
    .min(5)
    .max(40)
    .refine((value) => normalizePhoneNumber(value).length >= 5, {
      message: "Phone number must include digits."
    })
    .optional(),
  whatsapp_match_name: z.string().trim().max(120).optional(),
  is_active: z.boolean().optional()
});

export function createContactsRouter(repos: AppRepositories): Router {
  const router = Router();

  router.get("/", (_req, res) => {
    res.json({ contacts: repos.contacts.list() });
  });

  router.post("/", (req, res, next) => {
    try {
      const payload = createContactSchema.parse(req.body);
      const contact = repos.contacts.create(payload);
      res.status(201).json({ contact });
    } catch (error) {
      next(error);
    }
  });

  router.patch("/:id", (req, res, next) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(id) || id <= 0) {
        res.status(400).json({ error: "invalid_id", message: "Contact ID must be a positive integer." });
        return;
      }
      const payload = updateContactSchema.parse(req.body);
      const updated = repos.contacts.update(id, payload);
      if (!updated) {
        res.status(404).json({ error: "not_found", message: "Contact not found." });
        return;
      }
      res.json({ contact: updated });
    } catch (error) {
      next(error);
    }
  });

  router.delete("/:id", (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: "invalid_id", message: "Contact ID must be a positive integer." });
      return;
    }
    const deleted = repos.contacts.delete(id);
    if (!deleted) {
      res.status(404).json({ error: "not_found", message: "Contact not found." });
      return;
    }
    res.status(204).send();
  });

  return router;
}
