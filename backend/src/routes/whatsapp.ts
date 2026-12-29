import { Router } from "express";
import { z } from "zod";
import type { AppRepositories } from "../repositories/interfaces";
import type { WhatsAppManager } from "../services/baileysService";
import { normalizePhoneNumber } from "../types/models";

const pairSchema = z.object({
  phoneNumber: z.string().trim().min(7).max(32)
});

const selectBatchSchema = z.object({
  phoneNumbers: z.array(z.string().trim().min(5)).min(1)
});

const selectSingleSchema = z.object({
  phoneNumber: z.string().trim().min(5),
  displayName: z.string().trim().max(120).optional()
});

export function createWhatsAppRouter(
  whatsapp: WhatsAppManager,
  repos: AppRepositories
): Router {
  const router = Router();

  router.get("/status", (_req, res) => {
    res.json(whatsapp.getStatus());
  });

  router.post("/pair", async (req, res) => {
    const parsed = pairSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "invalid_phone_number",
        message: "Enter a valid phone number including country code."
      });
      return;
    }

    const cleanNumber = normalizePhoneNumber(parsed.data.phoneNumber);
    if (cleanNumber.length < 7) {
      res.status(400).json({
        error: "invalid_phone_number",
        message: "Phone number must contain at least 7 digits including country code."
      });
      return;
    }

    try {
      const pairingCode = await whatsapp.requestPairingCode(cleanNumber);
      res.json({ pairingCode });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not generate pairing code.";
      const status = /rate[-_\s]?overlimit|429/i.test(message) ? 429 : 400;
      res.status(status).json({
        error: status === 429 ? "rate_overlimit" : "pairing_failed",
        message
      });
    }
  });

  router.get("/contacts", (req, res) => {
    const search = typeof req.query.search === "string" ? req.query.search : undefined;
    const contacts = repos.whatsappContacts.list(search);
    res.json({ contacts });
  });

  router.post("/contacts/sync", async (_req, res) => {
    try {
      const count = await whatsapp.resyncContacts();
      const contacts = repos.whatsappContacts.list();
      res.json({ count, contacts });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not sync WhatsApp contacts.";
      res.status(400).json({
        error: "sync_failed",
        message
      });
    }
  });

  router.post("/contacts/select", (req, res) => {
    const batchResult = selectBatchSchema.safeParse(req.body);
    const singleResult = selectSingleSchema.safeParse(req.body);

    const targets: Array<{ phoneNumber: string; displayName?: string }> = [];
    if (batchResult.success) {
      for (const phone of batchResult.data.phoneNumbers) {
        targets.push({ phoneNumber: phone });
      }
    } else if (singleResult.success) {
      targets.push({
        phoneNumber: singleResult.data.phoneNumber,
        displayName: singleResult.data.displayName
      });
    } else {
      res.status(400).json({
        error: "validation_error",
        message: "Provide phoneNumbers array or phoneNumber."
      });
      return;
    }

    const existingContacts = repos.contacts.list();
    const existingByPhone = new Map(
      existingContacts
        .filter((contact) => contact.phone_number)
        .map((contact) => [normalizePhoneNumber(contact.phone_number ?? ""), contact])
    );

    const selected = [];
    const seen = new Set<string>();

    for (const target of targets) {
      const cleanPhone = normalizePhoneNumber(target.phoneNumber);
      if (cleanPhone.length < 5 || seen.has(cleanPhone)) continue;
      seen.add(cleanPhone);

      const cached = repos.whatsappContacts.findByPhone(cleanPhone);
      const resolvedName =
        target.displayName?.trim() ||
        cached?.name?.trim() ||
        cached?.notify_name?.trim() ||
        `+${cleanPhone}`;

      const existing = existingByPhone.get(cleanPhone);
      if (existing) {
        const updated = repos.contacts.update(existing.id, {
          is_active: true,
          ...(target.displayName?.trim() ? { display_name: resolvedName } : {})
        });
        if (updated) selected.push(updated);
      } else {
        const created = repos.contacts.create({
          display_name: resolvedName,
          phone_number: cleanPhone,
          whatsapp_match_name: resolvedName,
          is_active: true
        });
        existingByPhone.set(cleanPhone, created);
        selected.push(created);
      }
    }

    res.status(201).json({
      count: selected.length,
      contacts: selected
    });
  });

  router.post("/logout", async (_req, res, next) => {
    try {
      await whatsapp.logout();
      res.json({ status: "logged_out", whatsapp: whatsapp.getStatus() });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
