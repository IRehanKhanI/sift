import { loadConfig } from "./config";
import { createSqliteRepositories } from "./repositories/sqlite/connection";
import { createApp } from "./server";
import { BaileysWhatsAppService } from "./services/baileysService";
import { IngestionService } from "./services/ingestionService";
import { SwitchableClassifier } from "./services/switchableClassifier";

const config = loadConfig();
const repos = createSqliteRepositories(config.dbPath);
const classifier = new SwitchableClassifier(config);

const ingestionService = new IngestionService(
  repos,
  classifier,
  config.uploadsDir,
  config.correlationWindowMs
);

const whatsapp = new BaileysWhatsAppService(config.baileysAuthDir, repos, ingestionService);
const { app } = createApp(config, repos, classifier, whatsapp);

const server = app.listen(config.port, config.host, () => {
  const ai = classifier.getSnapshot();
  console.log(`Sift backend listening on http://${config.host}:${config.port}`);
  console.log(`SQLite DB: ${config.dbPath}`);
  console.log(`Uploads dir: ${config.uploadsDir}`);
  console.log(`Baileys auth dir: ${config.baileysAuthDir}`);
  console.log(`AI mode: ${ai.provider} (${ai.active_model})`);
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
