import { loadConfig } from "./config";
import { createSqliteRepositories } from "./repositories/sqlite/connection";
import { createApp } from "./server";
import { BaileysWhatsAppService } from "./services/baileysService";
import { GeminiSlipParser } from "./services/geminiSlipParser";
import { IngestionService } from "./services/ingestionService";

const config = loadConfig();
const repos = createSqliteRepositories(config.dbPath);
const parser = new GeminiSlipParser(config);

const ingestionService = new IngestionService(
  repos,
  parser,
  config.uploadsDir,
  config.correlationWindowMs
);

const whatsapp = new BaileysWhatsAppService(config.baileysAuthDir, repos, ingestionService);
const { app } = createApp(config, repos, parser, whatsapp);

const server = app.listen(config.port, config.host, () => {
  const ai = parser.getSettings();
  console.log(`Sift backend listening on http://${config.host}:${config.port}`);
  console.log(`SQLite DB: ${config.dbPath}`);
  console.log(`Uploads dir: ${config.uploadsDir}`);
  console.log(`Baileys auth dir: ${config.baileysAuthDir}`);
  console.log(`Gemini model: ${ai.model} (key: ${ai.api_key_source})`);
});

void whatsapp.start().catch((error) => {
  console.error("Failed to start Baileys WhatsApp client:", error);
});

function shutdown(): void {
  whatsapp.stop();
  server.close(() => {
    repos.close();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
