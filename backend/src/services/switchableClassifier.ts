import fs from "node:fs";
import path from "node:path";
import type { AppConfig } from "../config";
import { LocalFallbackClassifier } from "./localFallbackClassifier";
import {
  OpenAIClassifier,
  type ClassificationRequest,
  type ClassificationResult,
  type Classifier
} from "./openaiClassifier";

export type AIProviderMode = "free" | "paid";

export interface AISettingsSnapshot {
  provider: AIProviderMode;
  free_base_url: string;
  free_model: string;
  paid_base_url: string;
  paid_model: string;
  has_free_key: boolean;
  has_paid_key: boolean;
  active_model: string;
  local_fallback_active: boolean;
}

export interface UpdateAISettingsInput {
  provider?: AIProviderMode;
  free_base_url?: string;
  free_model?: string;
  free_api_key?: string;
  paid_model?: string;
  paid_api_key?: string;
}

interface PersistedAISettings {
  provider: AIProviderMode;
  freeBaseUrl: string;
  freeModel: string;
  freeApiKey: string;
  paidBaseUrl: string;
  paidModel: string;
  paidApiKey: string;
}

const DEFAULT_FREE_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";
const DEFAULT_FREE_MODEL = "gemini-2.5-flash";
const DEFAULT_PAID_BASE_URL = "https://api.openai.com/v1";

function isPlaceholderKey(value: string): boolean {
  const trimmed = value.trim();
  return (
    !trimmed ||
    trimmed === "your_openai_api_key_here" ||
    trimmed === "your_free_gemini_api_key"
  );
}

export class SwitchableClassifier implements Classifier {
  private readonly settingsPath: string;
  private state: PersistedAISettings;
  private readonly localFallback = new LocalFallbackClassifier();

  constructor(config: AppConfig) {
    this.settingsPath = path.join(path.dirname(config.dbPath), "ai_settings.json");
    const envIsGemini = config.openaiBaseUrl.includes("generativelanguage.googleapis.com");

    const defaults: PersistedAISettings = {
      provider: envIsGemini || isPlaceholderKey(config.openaiApiKey) ? "free" : "paid",
      freeBaseUrl: process.env.FREE_AI_BASE_URL?.trim() || (envIsGemini ? config.openaiBaseUrl : DEFAULT_FREE_BASE_URL),
      freeModel: process.env.FREE_AI_MODEL?.trim() || (envIsGemini ? config.openaiModel : DEFAULT_FREE_MODEL),
      freeApiKey: process.env.FREE_AI_API_KEY?.trim() || (envIsGemini ? config.openaiApiKey : ""),
      paidBaseUrl: DEFAULT_PAID_BASE_URL,
      paidModel: !envIsGemini && config.openaiModel ? config.openaiModel : "gpt-6-luna",
      paidApiKey: !envIsGemini && !isPlaceholderKey(config.openaiApiKey) ? config.openaiApiKey : ""
    };

    this.state = this.loadPersisted(defaults);
  }

  getSnapshot(): AISettingsSnapshot {
    const hasFreeKey = !isPlaceholderKey(this.state.freeApiKey);
    const hasPaidKey = !isPlaceholderKey(this.state.paidApiKey);
    const localFallbackActive = this.state.provider === "free" && !hasFreeKey;

    return {
      provider: this.state.provider,
      free_base_url: this.state.freeBaseUrl,
      free_model: this.state.freeModel,
      paid_base_url: this.state.paidBaseUrl,
      paid_model: this.state.paidModel,
      has_free_key: hasFreeKey,
      has_paid_key: hasPaidKey,
      active_model:
        this.state.provider === "paid"
          ? this.state.paidModel
          : localFallbackActive
            ? "local-keyword-fallback"
            : this.state.freeModel,
      local_fallback_active: localFallbackActive
    };
  }

  update(input: UpdateAISettingsInput): AISettingsSnapshot {
    if (input.provider === "free" || input.provider === "paid") {
      this.state.provider = input.provider;
    }
    if (input.free_base_url !== undefined && input.free_base_url.trim()) {
      this.state.freeBaseUrl = input.free_base_url.trim().replace(/\/+$/, "");
    }
    if (input.free_model !== undefined && input.free_model.trim()) {
      this.state.freeModel = input.free_model.trim();
    }
    if (input.free_api_key !== undefined) {
      this.state.freeApiKey = input.free_api_key.trim();
    }
    if (input.paid_model !== undefined && input.paid_model.trim()) {
      this.state.paidModel = input.paid_model.trim();
    }
    if (input.paid_api_key !== undefined) {
      this.state.paidApiKey = input.paid_api_key.trim();
    }

    this.savePersisted();
    return this.getSnapshot();
  }

  async classify(request: ClassificationRequest): Promise<ClassificationResult> {
    if (this.state.provider === "paid") {
      const paidClassifier = new OpenAIClassifier(
        this.state.paidApiKey,
        this.state.paidModel,
        this.state.paidBaseUrl
      );
      return paidClassifier.classify(request);
    }

    if (isPlaceholderKey(this.state.freeApiKey)) {
      return this.localFallback.classify(request);
    }

    const freeClassifier = new OpenAIClassifier(
      this.state.freeApiKey,
      this.state.freeModel,
      this.state.freeBaseUrl
    );
    return freeClassifier.classify(request);
  }

  private loadPersisted(fallback: PersistedAISettings): PersistedAISettings {
    try {
      if (!fs.existsSync(this.settingsPath)) {
        return fallback;
      }
      const parsed = JSON.parse(fs.readFileSync(this.settingsPath, "utf-8")) as Partial<PersistedAISettings>;
      return {
        provider: parsed.provider === "paid" ? "paid" : "free",
        freeBaseUrl: parsed.freeBaseUrl?.trim() || fallback.freeBaseUrl,
        freeModel: parsed.freeModel?.trim() || fallback.freeModel,
        freeApiKey: parsed.freeApiKey !== undefined ? parsed.freeApiKey : fallback.freeApiKey,
        paidBaseUrl: parsed.paidBaseUrl?.trim() || fallback.paidBaseUrl,
        paidModel: parsed.paidModel?.trim() || fallback.paidModel,
        paidApiKey: parsed.paidApiKey !== undefined ? parsed.paidApiKey : fallback.paidApiKey
      };
    } catch {
      return fallback;
    }
  }

  private savePersisted(): void {
    try {
      fs.mkdirSync(path.dirname(this.settingsPath), { recursive: true });
      fs.writeFileSync(this.settingsPath, JSON.stringify(this.state, null, 2));
    } catch (error) {
      console.error("Failed to persist AI settings:", error);
    }
  }
}
