import fs from "node:fs";
import cors from "cors";
import express, { type Express } from "express";
import type { AppConfig } from "./config";
import { errorHandler } from "./middleware/errorHandler";
import type { AppRepositories } from "./repositories/interfaces";
import { createAISettingsRouter } from "./routes/aiSettings";
import { createCategoriesRouter } from "./routes/categories";
import { createContactsRouter } from "./routes/contacts";
import { createEntriesRouter } from "./routes/entries";
import { createHealthRouter } from "./routes/health";
import { createIngestRouter } from "./routes/ingest";
import { createReportsRouter } from "./routes/reports";
import { createWhatsAppRouter } from "./routes/whatsapp";
import type { WhatsAppManager } from "./services/baileysService";
import { GeminiSlipParser, type SlipParser } from "./services/geminiSlipParser";
import { IngestionService } from "./services/ingestionService";

export function createApp(
  config: AppConfig,
  repos: AppRepositories,
  parser: SlipParser,
  whatsapp?: WhatsAppManager
): { app: Express; ingestionService: IngestionService } {
  const app = express();

  fs.mkdirSync(config.uploadsDir, { recursive: true });

  app.use(
    cors({
      origin: true,
      methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Gemini-Model", "X-Gemini-Api-Key"]
    })
  );
  app.use(express.json({ limit: "4mb" }));
  app.use("/uploads", express.static(config.uploadsDir));

  const ingestionService = new IngestionService(
    repos,
    parser,
    config.uploadsDir,
    config.correlationWindowMs
  );

  const waManager: WhatsAppManager = whatsapp ?? {
    getStatus: () => ({
      status: "disconnected",
      pairingCode: null,
      qrCode: null,
      qr_data_url: null,
      linkedPhone: null,
      last_error: null
    }),
    requestPairingCode: async () => {
      throw new Error("WhatsApp service unavailable.");
    },
    resyncContacts: async () => 0,
    start: async () => {},
    logout: async () => {},
    stop: () => {}
  };

  const geminiParser = parser instanceof GeminiSlipParser ? parser : undefined;

  app.use("/health", createHealthRouter(repos, config, waManager, geminiParser));
  if (geminiParser) {
    app.use("/api/ai/settings", createAISettingsRouter(geminiParser));
  }
  app.use("/api/whatsapp", createWhatsAppRouter(waManager, repos));
  app.use("/api/ingest", createIngestRouter(ingestionService));
  app.use("/api/reports", createReportsRouter(repos));
  app.use("/api/entries", createEntriesRouter(repos));
  app.use("/api/contacts", createContactsRouter(repos));
  app.use("/api/categories", createCategoriesRouter(repos));

  app.use((_req, res) => {
    res.status(404).json({
      error: "not_found",
      message: "Endpoint not found."
    });
  });

  app.use(errorHandler);
  return { app, ingestionService };
}
