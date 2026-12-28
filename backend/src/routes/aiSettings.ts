import { Router } from "express";
import { z } from "zod";
import type { SwitchableClassifier } from "../services/switchableClassifier";

const updateSchema = z.object({
  provider: z.enum(["free", "paid"]).optional(),
  free_base_url: z.string().trim().max(300).optional(),
  free_model: z.string().trim().max(120).optional(),
  free_api_key: z.string().trim().max(300).optional(),
  paid_model: z.string().trim().max(120).optional(),
  paid_api_key: z.string().trim().max(300).optional()
});

export function createAISettingsRouter(classifier: SwitchableClassifier): Router {
  const router = Router();

  router.get("/", (_req, res) => {
    res.json(classifier.getSnapshot());
  });

  router.patch("/", (req, res, next) => {
    try {
      const payload = updateSchema.parse(req.body);
      const updated = classifier.update(payload);
      res.json(updated);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
