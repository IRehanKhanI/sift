import path from "node:path";

export interface AppConfig {
  port: number;
  host: string;
  openaiApiKey: string;
  openaiModel: string;
  openaiBaseUrl: string;
  dbPath: string;
  uploadsDir: string;
  baileysAuthDir: string;
  correlationWindowMs: number;
}

export function loadConfig(): AppConfig {
  const portRaw = process.env.PORT ?? "3000";
  const parsedPort = Number.parseInt(portRaw, 10);
  const correlationRaw = process.env.CORRELATION_WINDOW_MS ?? "45000";
  const parsedCorrelation = Number.parseInt(correlationRaw, 10);

  return {
    port: Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3000,
    host: "0.0.0.0",
    openaiApiKey: process.env.OPENAI_API_KEY?.trim() || "",
    openaiModel: process.env.OPENAI_MODEL?.trim() || "gpt-6-luna",
    openaiBaseUrl: (process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/+$/, ""),
    dbPath: path.resolve(process.env.DB_PATH?.trim() || "./data/app.db"),
    uploadsDir: path.resolve(process.env.UPLOADS_DIR?.trim() || "./uploads"),
    baileysAuthDir: path.resolve(process.env.BAILEYS_AUTH_DIR?.trim() || "./data/baileys_auth"),
    correlationWindowMs:
      Number.isFinite(parsedCorrelation) && parsedCorrelation >= 0 ? parsedCorrelation : 45000
  };
}
