import fs from "node:fs";
import path from "node:path";
import type { Category } from "../types/models";

export interface ClassificationRequest {
  textContent: string | null;
  correlatedTexts: string[];
  imagePath: string | null;
  activeCategories: Category[];
}

export interface NewCategoryProposal {
  name: string;
  description: string;
}

export interface ClassificationResult {
  existingCategories: string[];
  newCategories: NewCategoryProposal[];
}

export interface Classifier {
  classify(request: ClassificationRequest): Promise<ClassificationResult>;
}

function guessMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  return "image/jpeg";
}

function buildSystemPrompt(categories: Category[]): string {
  const existingBlock =
    categories.length > 0
      ? [
          "Currently existing active categories (ALWAYS reuse matching ones exactly by name before creating anything new):",
          ...categories.map((cat) => {
            const desc = cat.description.trim() ? `: ${cat.description.trim()}` : "";
            return `- ${cat.name}${desc}`;
          })
        ].join("\n")
      : "There are currently NO existing categories yet. Create concise, reusable categories for this content.";

  return [
    "You categorize incoming WhatsApp messages and images for a personal ledger.",
    "Always prefer reusing existing active categories whenever they fit.",
    "Only propose a new category when the content genuinely represents a distinct topic not covered by existing categories.",
    "Never create near-duplicates of existing categories.",
    "Keep new category names short (1-3 words, Title Case) and reusable, with a 1-sentence description.",
    "An item can belong to one, multiple, or ALL categories.",
    existingBlock
  ].join("\n\n");
}

function extractResponseText(payload: unknown): string {
  if (!payload || typeof payload !== "object") {
    return "";
  }
  const record = payload as Record<string, unknown>;
  if (typeof record.output_text === "string") {
    return record.output_text;
  }

  const output = record.output;
  if (Array.isArray(output)) {
    for (const item of output) {
      if (!item || typeof item !== "object") continue;
      const content = (item as Record<string, unknown>).content;
      if (!Array.isArray(content)) continue;
      for (const part of content) {
        if (!part || typeof part !== "object") continue;
        const partRecord = part as Record<string, unknown>;
        if (typeof partRecord.text === "string") {
          return partRecord.text;
        }
      }
    }
  }

  const choices = record.choices;
  if (Array.isArray(choices) && choices.length > 0) {
    const first = choices[0] as Record<string, unknown>;
    const message = first?.message as Record<string, unknown> | undefined;
    if (message && typeof message.content === "string") {
      return message.content;
    }
  }

  return "";
}

export class OpenAIClassifier implements Classifier {
  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly baseUrl: string
  ) {}

  async classify(request: ClassificationRequest): Promise<ClassificationResult> {
    if (!this.apiKey || this.apiKey === "your_openai_api_key_here") {
      throw new Error("OPENAI_API_KEY is not configured on the backend.");
    }

    const allowedLookup = new Map(
      request.activeCategories.map((c) => [c.name.trim().toLowerCase(), c.name])
    );

    const userContent: Array<Record<string, unknown>> = [];
    const textParts: string[] = [];

    if (request.textContent?.trim()) {
      textParts.push(`Primary message text:\n${request.textContent.trim()}`);
    }
    if (request.correlatedTexts.length > 0) {
      textParts.push(
        `Recent sequential messages from the same contact (within correlation window):\n${request.correlatedTexts
          .map((line, index) => `${index + 1}. ${line}`)
          .join("\n")}`
      );
    }
    if (textParts.length === 0) {
      textParts.push("Categorize the attached image by reusing existing categories or creating new ones.");
    }

    userContent.push({
      type: "text",
      text: textParts.join("\n\n")
    });

    if (request.imagePath) {
      const imageBuffer = fs.readFileSync(request.imagePath);
      const mimeType = guessMimeType(request.imagePath);
      const dataUrl = `data:${mimeType};base64,${imageBuffer.toString("base64")}`;
      userContent.push({
        type: "image_url",
        image_url: {
          url: dataUrl,
          detail: "auto"
        }
      });
    }

    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`
      },
      body: JSON.stringify({
        model: this.model,
        messages: [
          {
            role: "system",
            content: buildSystemPrompt(request.activeCategories)
          },
          {
            role: "user",
            content: userContent
          }
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "dynamic_category_classification",
            strict: true,
            schema: {
              type: "object",
              properties: {
                existing_categories: {
                  type: "array",
                  items: { type: "string" }
                },
                new_categories: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      name: { type: "string" },
                      description: { type: "string" }
                    },
                    required: ["name", "description"],
                    additionalProperties: false
                  }
                }
              },
              required: ["existing_categories", "new_categories"],
              additionalProperties: false
            }
          }
        }
      })
    });

    if (!response.ok) {
      const bodyText = await response.text().catch(() => "");
      throw new Error(`OpenAI API error (${response.status}): ${bodyText || response.statusText}`);
    }

    const payload = await response.json();
    const rawText = extractResponseText(payload);
    if (!rawText) {
      return { existingCategories: [], newCategories: [] };
    }

    const parsed = JSON.parse(rawText) as {
      existing_categories?: unknown;
      new_categories?: unknown;
    };

    const matchedExisting = new Set<string>();
    const promotedNew: NewCategoryProposal[] = [];
    const seenNewLower = new Set<string>();

    if (Array.isArray(parsed.existing_categories)) {
      for (const candidate of parsed.existing_categories) {
        if (typeof candidate !== "string") continue;
        const trimmed = candidate.trim();
        if (!trimmed) continue;
        const canonical = allowedLookup.get(trimmed.toLowerCase());
        if (canonical) {
          matchedExisting.add(canonical);
        } else if (!seenNewLower.has(trimmed.toLowerCase())) {
          seenNewLower.add(trimmed.toLowerCase());
          promotedNew.push({ name: trimmed, description: "" });
        }
      }
    }

    if (Array.isArray(parsed.new_categories)) {
      for (const entry of parsed.new_categories) {
        if (!entry || typeof entry !== "object") continue;
        const rec = entry as { name?: unknown; description?: unknown };
        if (typeof rec.name !== "string") continue;
        const name = rec.name.trim().slice(0, 80);
        if (!name) continue;
        const lower = name.toLowerCase();
        const existingMatch = allowedLookup.get(lower);
        if (existingMatch) {
          matchedExisting.add(existingMatch);
          continue;
        }
        if (seenNewLower.has(lower)) continue;
        seenNewLower.add(lower);
        const description =
          typeof rec.description === "string" ? rec.description.trim().slice(0, 300) : "";
        promotedNew.push({ name, description });
      }
    }

    return {
      existingCategories: Array.from(matchedExisting),
      newCategories: promotedNew
    };
  }
}
