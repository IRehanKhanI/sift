import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import type { IngestionService } from "../services/ingestionService";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 15 * 1024 * 1024
  }
});

const ingestBodySchema = z.object({
  sender_phone: z.string().trim().optional().nullable(),
  sender_name: z.string().trim().optional().nullable(),
  whatsapp_message_id: z.string().trim().optional().nullable(),
  text_content: z.string().optional().nullable(),
  item_type: z.enum(["image", "text", "image_with_caption"]).optional().default("text"),
  received_at: z.string().optional(),
  image_hash: z.string().optional().nullable()
});

export function createIngestRouter(ingestionService: IngestionService): Router {
  const router = Router();

  router.post("/", upload.single("image"), async (req, res, next) => {
    try {
      const parsed = ingestBodySchema.parse(req.body);
      const result = await ingestionService.ingest({
        senderPhone: parsed.sender_phone ?? null,
        senderName: parsed.sender_name ?? null,
        whatsappMessageId: parsed.whatsapp_message_id ?? null,
        textContent: parsed.text_content ?? null,
        itemType: parsed.item_type,
        receivedAt: parsed.received_at ?? new Date().toISOString(),
        imageHash: parsed.image_hash ?? null,
        imageBuffer: req.file?.buffer ?? null,
        imageOriginalName: req.file?.originalname ?? null
      });

      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
