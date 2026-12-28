import fs from "node:fs";
import cors from "cors";
import express, { type Express } from "express";
import type { AppConfig } from "./config";
import { errorHandler } from "./middleware/errorHandler";
import type { AppRepositories } from "./repositories/interfaces";
import { createAISettingsRouter } from "./routes/aiSettings";
import { createCategoriesRouter } from "./routes/categories";
import { createContactsRouter } from "./routes/contacts";
import { createHealthRouter } from "./routes/health";
import { createIngestRouter } from "./routes/ingest";
import { createReportsRouter } from "./routes/reports";
import { createWhatsAppRouter } from "./routes/whatsapp";
import type { WhatsAppManager } from "./services/baileysService";
import { IngestionService } from "./services/ingestionService";
import type { Classifier } from "./services/openaiClassifier";
import { SwitchableClassifier } from "./services/switchableClassifier";

export function createApp(
  config: AppConfig,
  repos: AppRepositories,
  classifier: Classifier,
  whatsapp?: WhatsAppManager
): { app: Express; ingestionService: IngestionService } {
  const app = express();

  fs.mkdirSync(config.uploadsDir, { recursive: true });

  app.use(
    cors({
      origin: true,
      methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-OpenAI-Model", "X-OpenAI-Api-Key"]
    })
  );
  app.use(express.json({ limit: "4mb" }));
  app.use("/uploads", express.static(config.uploadsDir));

  const ingestionService = new IngestionService(
    repos,
    classifier,
    config.uploadsDir,
    config.correlationWindowMs
  );

  const waManager: WhatsAppManager = whatsapp ?? {
    getStatus: () => ({
      state: "disconnected",
      phone_number: null,
      qr: null,
      qr_data_url: null,
      last_error: null
    }),
    start: async () => {},
    logout: async () => {},
    stop: () => {}
  };

  const switchable = classifier instanceof SwitchableClassifier ? classifier : undefined;

  app.use("/health", createHealthRouter(repos, config, waManager, switchable));
  if (switchable) {
    app.use("/api/ai/settings", createAISettingsRouter(switchable));
  }
  app.use("/api/whatsapp", createWhatsAppRouter(waManager));
  app.use("/api/ingest", createIngestRouter(ingestionService));
  app.use("/api/reports", createReportsRouter(repos));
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
