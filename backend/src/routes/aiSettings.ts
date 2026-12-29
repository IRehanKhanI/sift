import { Router } from "express";
import { z } from "zod";
import { ALLOWED_GEMINI_MODELS } from "../config";
import type { GeminiSlipParser } from "../services/geminiSlipParser";

const updateSchema = z.object({
  model: z.enum(ALLOWED_GEMINI_MODELS).optional(),
  api_key: z.string().trim().max(300).optional()
});

export function createAISettingsRouter(parser: GeminiSlipParser): Router {
  const router = Router();

  router.get("/", (_req, res) => {
    res.json(parser.getSettings());
  });

  router.patch("/", (req, res, next) => {
    try {
      const payload = updateSchema.parse(req.body);
      const updated = parser.updateSettings(payload);
      res.json(updated);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
