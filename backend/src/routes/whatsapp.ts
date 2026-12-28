import { Router } from "express";
import type { WhatsAppManager } from "../services/baileysService";

export function createWhatsAppRouter(whatsapp: WhatsAppManager): Router {
  const router = Router();

  router.get("/status", (_req, res) => {
    res.json(whatsapp.getStatus());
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
