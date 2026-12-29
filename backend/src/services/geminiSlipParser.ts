import fs from "node:fs";
import path from "node:path";
import {
  ALLOWED_GEMINI_MODELS,
  DEFAULT_GEMINI_MODEL,
  type AppConfig,
  type GeminiModelId
} from "../config";
import type { Category, ParsedSlip, ParsedSlipEntry, SlipParseResult } from "../types/models";

export interface SlipParseRequest {
  textContent: string | null;
  correlatedTexts: string[];
  imagePath: string | null;
  activeCategories: Category[];
}

export interface SlipParser {
  parse(request: SlipParseRequest): Promise<SlipParseResult>;
}

export interface GeminiSettingsSnapshot {
  model: GeminiModelId;
  allowed_models: readonly GeminiModelId[];
  has_api_key: boolean;
  api_key_source: "override" | "env" | "none";
}

export interface UpdateGeminiSettingsInput {
  model?: string;
  api_key?: string;
}

interface PersistedGeminiSettings {
  model: GeminiModelId;
  apiKeyOverride: string;
}

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

function guessMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  return "image/jpeg";
}

function isPlaceholderKey(value: string): boolean {
  const trimmed = value.trim();
  return !trimmed || trimmed === "your_gemini_api_key_here";
}

function normalizeModelId(raw: string | undefined): GeminiModelId {
  const candidate = raw?.trim();
  if (candidate && (ALLOWED_GEMINI_MODELS as readonly string[]).includes(candidate)) {
    return candidate as GeminiModelId;
  }
  return DEFAULT_GEMINI_MODEL;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const seconds = Number.parseFloat(headerValue);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.ceil(seconds * 1000);
  }
  return null;
}

function buildSystemInstruction(categories: Category[]): string {
  const categoryLines = categories.map((cat) => {
    const desc = cat.description.trim() ? `: ${cat.description.trim()}` : "";
    return `- ${cat.name}${desc}`;
  });

  return [
    "You are a precision OCR and classification parser for handwritten WhatsApp slip photos and text messages.",
    "Return strictly JSON matching the provided schema. Do NOT sum, aggregate, or invent entries.",
    "Active categories (assign every entry to exactly one exact category name from this list):",
    ...categoryLines,
    "Exact domain parsing rules:",
    "1. Handwritten entries only: completely ignore printed slip serial numbers (e.g., 4851-4860), printed 'No' headers, printed logos, and printed symbols.",
    "2. Slip date detection: a number written at the top of each slip with a double underline (e.g., 20) represents the day of the current month. Put it in slip_date as the day string (e.g., '20'). NEVER count it as a digit entry.",
    "3. Cost parsing: the number on the right side after '-' is the cost (numeric amount) for that entry. Use 0 only if no cost is readable.",
    "4. Vertical line cost propagation: if a vertical line is drawn top-to-bottom across multiple rows with a cost written at the top, apply that exact same cost to EVERY handwritten entry spanned by that vertical line.",
    "5. Circled handwritten totals: if a slip has a circled handwritten subtotal, record that numeric value in slip_printed_or_circled_total strictly for server-side cross-checking. Otherwise set it to null.",
    "6. Multi-slip photos: a single photo may contain multiple slips arranged in columns or rows. Create one slip object per distinct slip, include its printed serial number purely as slip_ref (never counted), and extract every handwritten entry across ALL slips.",
    "7. Fallback & uncertainty: if shorthand is ambiguous or unreadable (e.g., 'X X - 100'), assign category 'Unclear / Needs Review' and set needs_review to true.",
    "8. Text-only messages: return one slip with slip_ref null, slip_date null, slip_printed_or_circled_total null, and extract each handwritten-style line or entry from the message text."
  ].join("\n");
}

function buildResponseSchema(categoryNames: string[]): Record<string, unknown> {
  return {
    type: "OBJECT",
    properties: {
      slips: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            slip_ref: { type: "STRING", nullable: true },
            slip_date: { type: "STRING", nullable: true },
            slip_printed_or_circled_total: { type: "NUMBER", nullable: true },
            entries: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  raw_text: { type: "STRING" },
                  category: {
                    type: "STRING",
                    enum: categoryNames
                  },
                  cost: { type: "NUMBER" },
                  needs_review: { type: "BOOLEAN" }
                },
                required: ["raw_text", "category", "cost", "needs_review"]
              }
            }
          },
          required: ["slip_ref", "slip_date", "slip_printed_or_circled_total", "entries"]
        }
      }
    },
    required: ["slips"]
  };
}

function extractGeminiText(payload: unknown): string {
  if (!payload || typeof payload !== "object") {
    return "";
  }
  const candidates = (payload as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return "";
  }
  const content = (candidates[0] as { content?: { parts?: unknown } }).content;
  const parts = content?.parts;
  if (!Array.isArray(parts)) {
    return "";
  }
  for (const part of parts) {
    if (part && typeof part === "object" && "text" in part) {
      const text = (part as { text?: unknown }).text;
      if (typeof text === "string" && text.trim()) {
        return text;
      }
    }
  }
  return "";
}

function sanitizeParsedPayload(raw: unknown, activeCategories: Category[]): SlipParseResult {
  const allowedLookup = new Map(activeCategories.map((c) => [c.name.toLowerCase(), c.name]));
  const fallbackCategory =
    allowedLookup.get("unclear / needs review") ?? activeCategories[0]?.name ?? "Unclear / Needs Review";

  if (!raw || typeof raw !== "object") {
    return { slips: [] };
  }

  const rawSlips = (raw as { slips?: unknown }).slips;
  if (!Array.isArray(rawSlips)) {
    return { slips: [] };
  }

  const slips: ParsedSlip[] = [];
  for (const candidateSlip of rawSlips) {
    if (!candidateSlip || typeof candidateSlip !== "object") continue;
    const slipObj = candidateSlip as {
      slip_ref?: unknown;
      slip_date?: unknown;
      slip_printed_or_circled_total?: unknown;
      entries?: unknown;
    };

    const slipRef =
      typeof slipObj.slip_ref === "string" && slipObj.slip_ref.trim()
        ? slipObj.slip_ref.trim()
        : null;
    const slipDate =
      typeof slipObj.slip_date === "string" && slipObj.slip_date.trim()
        ? slipObj.slip_date.trim()
        : typeof slipObj.slip_date === "number" && Number.isFinite(slipObj.slip_date)
          ? String(Math.trunc(slipObj.slip_date))
          : null;
    const circledTotal =
      typeof slipObj.slip_printed_or_circled_total === "number" &&
      Number.isFinite(slipObj.slip_printed_or_circled_total)
        ? slipObj.slip_printed_or_circled_total
        : null;

    const entries: ParsedSlipEntry[] = [];
    if (Array.isArray(slipObj.entries)) {
      for (const candidateEntry of slipObj.entries) {
        if (!candidateEntry || typeof candidateEntry !== "object") continue;
        const entryObj = candidateEntry as {
          raw_text?: unknown;
          category?: unknown;
          cost?: unknown;
          needs_review?: unknown;
        };

        const rawText = typeof entryObj.raw_text === "string" ? entryObj.raw_text.trim() : "";
        if (!rawText) continue;

        const categoryCandidate =
          typeof entryObj.category === "string" ? entryObj.category.trim().toLowerCase() : "";
        const canonicalCategory = allowedLookup.get(categoryCandidate) ?? fallbackCategory;
        const isFallback = canonicalCategory.toLowerCase() === "unclear / needs review";
        const parsedCost =
          typeof entryObj.cost === "number" && Number.isFinite(entryObj.cost) && entryObj.cost >= 0
            ? entryObj.cost
            : 0;
        const needsReview =
          isFallback ||
          entryObj.needs_review === true ||
          !allowedLookup.has(categoryCandidate);

        entries.push({
          raw_text: rawText,
          category: canonicalCategory,
          cost: parsedCost,
          needs_review: needsReview
        });
      }
    }

    if (entries.length > 0) {
      slips.push({
        slip_ref: slipRef,
        slip_date: slipDate,
        slip_printed_or_circled_total: circledTotal,
        entries
      });
    }
  }

  return { slips };
}

export class GeminiSlipParser implements SlipParser {
  private readonly settingsPath: string;
  private readonly envApiKey: string;
  private state: PersistedGeminiSettings;
  private queue: Promise<void> = Promise.resolve();
  private lastRequestCompletedMs = 0;
  private readonly minIntervalMs = 350;
  private readonly maxRetries = 1;
  private readonly baseBackoffMs = 900;
  private readonly textTimeoutMs = 15000;
  private readonly imageTimeoutMs = 35000;

  constructor(config: AppConfig) {
    this.settingsPath = path.join(path.dirname(config.dbPath), "ai_settings.json");
    this.envApiKey = config.geminiApiKey;
    const defaults: PersistedGeminiSettings = {
      model: normalizeModelId(config.geminiModel),
      apiKeyOverride: ""
    };
    this.state = this.loadPersisted(defaults);
  }

  getSettings(): GeminiSettingsSnapshot {
    const hasOverride = !isPlaceholderKey(this.state.apiKeyOverride);
    const hasEnv = !isPlaceholderKey(this.envApiKey);
    return {
      model: this.state.model,
      allowed_models: ALLOWED_GEMINI_MODELS,
      has_api_key: hasOverride || hasEnv,
      api_key_source: hasOverride ? "override" : hasEnv ? "env" : "none"
    };
  }

  updateSettings(input: UpdateGeminiSettingsInput): GeminiSettingsSnapshot {
    if (input.model !== undefined && input.model.trim()) {
      this.state.model = normalizeModelId(input.model);
    }
    if (input.api_key !== undefined) {
      this.state.apiKeyOverride = input.api_key.trim();
    }
    this.savePersisted();
    return this.getSettings();
  }

  parse(request: SlipParseRequest): Promise<SlipParseResult> {
    return this.enqueue(() => this.executeParse(request));
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      const waitMs = this.lastRequestCompletedMs + this.minIntervalMs - Date.now();
      if (waitMs > 0) {
        await sleep(waitMs);
      }
      try {
        return await task();
      } finally {
        this.lastRequestCompletedMs = Date.now();
      }
    });
    this.queue = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  private resolveApiKey(): string {
    if (!isPlaceholderKey(this.state.apiKeyOverride)) {
      return this.state.apiKeyOverride.trim();
    }
    return this.envApiKey.trim();
  }

  private async executeParse(request: SlipParseRequest): Promise<SlipParseResult> {
    if (request.activeCategories.length === 0) {
      return { slips: [] };
    }

    const apiKey = this.resolveApiKey();
    if (isPlaceholderKey(apiKey)) {
      throw new Error("GEMINI_API_KEY is not configured. Set it in backend/.env or Settings.");
    }

    const categoryNames = request.activeCategories.map((c) => c.name);
    const parts: Array<Record<string, unknown>> = [];
    const promptLines: string[] = [];

    if (request.textContent?.trim()) {
      promptLines.push(`Primary message text / caption:\n${request.textContent.trim()}`);
    }
    if (request.correlatedTexts.length > 0) {
      promptLines.push(
        `Recent sequential messages from the same contact (within 45s window):\n${request.correlatedTexts
          .map((line, idx) => `${idx + 1}. ${line}`)
          .join("\n")}`
      );
    }
    if (promptLines.length === 0) {
      promptLines.push("Extract every handwritten slip entry and cost from the attached image.");
    }

    parts.push({ text: promptLines.join("\n\n") });

    if (request.imagePath) {
      const imageBuffer = fs.readFileSync(request.imagePath);
      parts.push({
        inline_data: {
          mime_type: guessMimeType(request.imagePath),
          data: imageBuffer.toString("base64")
        }
      });
    }

    const body = JSON.stringify({
      system_instruction: {
        parts: [{ text: buildSystemInstruction(request.activeCategories) }]
      },
      contents: [
        {
          role: "user",
          parts
        }
      ],
      generationConfig: {
        temperature: 0,
        responseMimeType: "application/json",
        responseSchema: buildResponseSchema(categoryNames)
      }
    });

    const isImageRequest = Boolean(request.imagePath);
    const timeoutMs = isImageRequest ? this.imageTimeoutMs : this.textTimeoutMs;

    const candidateModels = Array.from(
      new Set<string>([
        this.state.model,
        "gemini-3.1-flash-lite",
        "gemini-flash-lite-latest",
        "gemini-3.5-flash-lite",
        "gemini-3.8-flash",
        "gemini-4-hydrogen",
        "gemini-flash-latest"
      ])
    );

    let lastError: Error | null = null;
    for (const modelId of candidateModels) {
      const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(modelId)}:generateContent`;
      try {
        const payload = await this.fetchWithBackoff(endpoint, apiKey, body, modelId, timeoutMs);
        const rawText = extractGeminiText(payload);
        if (!rawText) {
          return { slips: [] };
        }
        const parsedJson = JSON.parse(rawText) as unknown;
        if (modelId !== this.state.model) {
          console.log(`Gemini fallback succeeded with ${modelId} (configured: ${this.state.model}).`);
        }
        return sanitizeParsedPayload(parsedJson, request.activeCategories);
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        const shouldFallback =
          /\(503\)|\(429\)|\(404\)|rate limit|high demand|timeout|timed out|abort|unavailable/i.test(
            lastError.message
          );
        if (!shouldFallback) {
          throw lastError;
        }
        console.warn(`Gemini model ${modelId} failed (${lastError.message}); trying next fallback.`);
      }
    }

    throw lastError ?? new Error("All Gemini models failed.");
  }

  private async fetchWithBackoff(
    endpoint: string,
    apiKey: string,
    body: string,
    modelId: string,
    timeoutMs: number
  ): Promise<unknown> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      let response: Response;
      try {
        response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey
          },
          body,
          signal: controller.signal
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const isAbort =
          (error instanceof Error && error.name === "AbortError") ||
          /abort/i.test(message);
        if (isAbort) {
          throw new Error(`Gemini request timed out on ${modelId} after ${timeoutMs}ms.`);
        }
        throw error;
      } finally {
        clearTimeout(timeout);
      }

      if (response.ok) {
        return response.json();
      }

      const errorText = await response.text().catch(() => "");
      const isRetryable = response.status === 429 || response.status === 503;

      if (!isRetryable || attempt === this.maxRetries) {
        throw new Error(
          `Gemini API error (${response.status}) on ${modelId}: ${errorText || response.statusText}`
        );
      }

      const retryAfterMs = parseRetryAfterMs(response.headers.get("retry-after"));
      const exponential = this.baseBackoffMs * Math.pow(2, attempt);
      const jitter = Math.floor(Math.random() * 300);
      const delayMs = Math.min(5000, Math.max(retryAfterMs ?? 0, exponential + jitter));
      lastError = new Error(
        `Gemini rate limit (${response.status}) on ${modelId}, retrying in ${delayMs}ms.`
      );
      console.warn(lastError.message);
      await sleep(delayMs);
    }

    throw lastError ?? new Error("Gemini API request failed after retries.");
  }

  private loadPersisted(fallback: PersistedGeminiSettings): PersistedGeminiSettings {
    try {
      if (!fs.existsSync(this.settingsPath)) {
        return fallback;
      }
      const parsed = JSON.parse(
        fs.readFileSync(this.settingsPath, "utf-8")
      ) as Partial<PersistedGeminiSettings>;
      return {
        model: normalizeModelId(parsed.model ?? fallback.model),
        apiKeyOverride:
          typeof parsed.apiKeyOverride === "string"
            ? parsed.apiKeyOverride.trim()
            : fallback.apiKeyOverride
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
      console.error("Failed to persist Gemini settings:", error);
    }
  }
}
