import path from "node:path";

export const ALLOWED_GEMINI_MODELS = [
  "gemini-3.8-flash",
  "gemini-4-hydrogen",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite"
] as const;

export type GeminiModelId = (typeof ALLOWED_GEMINI_MODELS)[number];

export const DEFAULT_GEMINI_MODEL: GeminiModelId = "gemini-3.8-flash";

export interface AppConfig {
  port: number;
  host: string;
  geminiApiKey: string;
  geminiModel: string;
  dbPath: string;
  uploadsDir: string;
  baileysAuthDir: string;
  correlationWindowMs: number;
}

export function loadConfig(): AppConfig {
  const portRaw = process.env.PORT ?? "3000";
  const parsedPort = Number.parseInt(portRaw, 10);

  return {
    port: Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3000,
    host: "0.0.0.0",
    geminiApiKey: process.env.GEMINI_API_KEY?.trim() || "",
    geminiModel: process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL,
    dbPath: path.resolve("./data/app.db"),
    uploadsDir: path.resolve("./uploads"),
    baileysAuthDir: path.resolve("./data/baileys_auth"),
    correlationWindowMs: 45000
  };
}
