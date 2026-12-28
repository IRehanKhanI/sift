import { Router } from "express";
import type { AppConfig } from "../config";
import type { AppRepositories } from "../repositories/interfaces";
import type { WhatsAppManager } from "../services/baileysService";
import type { SwitchableClassifier } from "../services/switchableClassifier";

export function createHealthRouter(
  repos: AppRepositories,
  config: AppConfig,
  whatsapp: WhatsAppManager,
  aiSettings?: SwitchableClassifier
): Router {
  const router = Router();

  router.get("/", (_req, res) => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const waStatus = whatsapp.getStatus();
    const snapshot = aiSettings?.getSnapshot();

    res.json({
      status: "ok",
      timestamp: new Date().toISOString(),
      item_count: repos.items.countTotal(),
      today_count: repos.items.countSince(startOfToday.toISOString()),
      active_categories: repos.reports.getActiveCategoryCount(),
      model: snapshot?.active_model ?? config.openaiModel,
      ai_provider: snapshot?.provider ?? "free",
      local_fallback_active: snapshot?.local_fallback_active ?? false,
      whatsapp_state: waStatus.state,
      whatsapp_phone: waStatus.phone_number
    });
  });

  return router;
}
