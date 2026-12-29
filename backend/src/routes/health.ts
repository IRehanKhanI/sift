import { Router } from "express";
import type { AppConfig } from "../config";
import type { AppRepositories } from "../repositories/interfaces";
import type { WhatsAppManager } from "../services/baileysService";
import type { GeminiSlipParser } from "../services/geminiSlipParser";

export function createHealthRouter(
  repos: AppRepositories,
  config: AppConfig,
  whatsapp: WhatsAppManager,
  parser?: GeminiSlipParser
): Router {
  const router = Router();

  router.get("/", (_req, res) => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const waStatus = whatsapp.getStatus();
    const aiSnapshot = parser?.getSettings();

    res.json({
      status: "ok",
      timestamp: new Date().toISOString(),
      item_count: repos.items.countTotal(),
      today_count: repos.items.countSince(startOfToday.toISOString()),
      active_categories: repos.reports.getActiveCategoryCount(),
      model: aiSnapshot?.model ?? config.geminiModel,
      has_gemini_key: aiSnapshot?.has_api_key ?? Boolean(config.geminiApiKey),
      whatsapp_state: waStatus.status,
      whatsapp_phone: waStatus.linkedPhone
    });
  });

  return router;
}
