import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { AppRepositories } from "../repositories/interfaces";
import {
  normalizePhoneNumber,
  type ClassifiedItemResult,
  type ItemType
} from "../types/models";
import { CorrelationBuffer } from "./correlationBuffer";
import type { Classifier } from "./openaiClassifier";
import { resizeImageBuffer } from "./imageResizer";

export interface IngestRequestInput {
  senderPhone?: string | null;
  senderName?: string | null;
  whatsappMessageId?: string | null;
  textContent: string | null;
  itemType: ItemType;
  receivedAt: string;
  imageHash?: string | null;
  imageBuffer?: Buffer | null;
  imageOriginalName?: string | null;
}

export class ContactNotWhitelistedError extends Error {
  constructor(identifier: string) {
    super(`Contact '${identifier}' is not in the active whitelist.`);
    this.name = "ContactNotWhitelistedError";
  }
}

export class IngestionService {
  private readonly correlationBuffer: CorrelationBuffer;

  constructor(
    private readonly repos: AppRepositories,
    private readonly classifier: Classifier,
    private readonly uploadsDir: string,
    correlationWindowMs: number
  ) {
    this.correlationBuffer = new CorrelationBuffer(correlationWindowMs);
    fs.mkdirSync(this.uploadsDir, { recursive: true });
  }

  async ingest(input: IngestRequestInput): Promise<ClassifiedItemResult> {
    const trimmedMessageId = input.whatsappMessageId?.trim() || null;
    if (trimmedMessageId) {
      const existing = this.repos.items.findByWhatsappMessageId(trimmedMessageId);
      if (existing) {
        const contact = this.repos.contacts.findById(existing.contact_id);
        const categories = this.repos.items.getCategoryNamesForItem(existing.id);
        return {
          item: {
            ...existing,
            contact_display_name: contact?.display_name ?? existing.sender_phone ?? "Unknown",
            contact_whatsapp_name: contact?.whatsapp_match_name ?? existing.sender_phone ?? "Unknown",
            image_url: existing.image_path ? `/uploads/${path.basename(existing.image_path)}` : null,
            categories
          },
          matched_categories: categories,
          cache_hit: true,
          correlated_context_used: false,
          deduplicated: true
        };
      }
    }

    const phoneCandidate = input.senderPhone?.trim() || "";
    const nameCandidate = input.senderName?.trim() || "";
    const contact =
      (phoneCandidate ? this.repos.contacts.findActiveByPhone(phoneCandidate) : null) ??
      (nameCandidate ? this.repos.contacts.findActiveBySenderName(nameCandidate) : null);

    if (!contact) {
      throw new ContactNotWhitelistedError(phoneCandidate || nameCandidate || "unknown");
    }

    const normalizedSenderPhone = phoneCandidate
      ? normalizePhoneNumber(phoneCandidate)
      : contact.phone_number ?? null;

    const receivedAt = this.normalizeIsoTimestamp(input.receivedAt);
    let savedImagePath: string | null = null;
    let imageHash: string | null = input.imageHash?.trim().toLowerCase() || null;

    if (input.imageBuffer && input.imageBuffer.length > 0) {
      let preparedBuffer = input.imageBuffer;
      try {
        preparedBuffer = await resizeImageBuffer(input.imageBuffer);
      } catch {
        preparedBuffer = input.imageBuffer;
      }

      if (!imageHash) {
        imageHash = crypto.createHash("sha256").update(preparedBuffer).digest("hex");
      }

      const filename = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${imageHash.slice(0, 12)}.jpg`;
      savedImagePath = path.join(this.uploadsDir, filename);
      fs.writeFileSync(savedImagePath, preparedBuffer);
    }

    const itemType = this.resolveItemType(input.itemType, Boolean(savedImagePath), input.textContent);
    const correlation = this.correlationBuffer.getOrCreateContext(contact.id, receivedAt);

    const createdItem = this.repos.items.create({
      contact_id: contact.id,
      whatsapp_message_id: trimmedMessageId,
      sender_phone: normalizedSenderPhone,
      correlation_group_id: correlation.groupId,
      item_type: itemType,
      text_content: input.textContent?.trim() ? input.textContent.trim() : null,
      image_path: savedImagePath,
      image_hash: imageHash,
      received_at: receivedAt,
      processed_at: null,
      status: "processing"
    });

    const correlatedTexts =
      itemType === "image" || itemType === "image_with_caption" ? correlation.recentTexts : [];

    this.correlationBuffer.recordMessage(contact.id, correlation.groupId, createdItem.text_content, receivedAt);

    const activeCategories = this.repos.categories.listActive();
    const categoryByLowerName = new Map(activeCategories.map((cat) => [cat.name.toLowerCase(), cat]));

    let matchedNames: string[] = [];
    let cacheHit = false;

    try {
      if (imageHash) {
        const cached = this.repos.imageCache.findByHash(imageHash);
        if (cached) {
          cacheHit = true;
          matchedNames = cached.assigned_categories;
        }
      }

      if (!cacheHit) {
        const classification = await this.classifier.classify({
          textContent: createdItem.text_content,
          correlatedTexts,
          imagePath: savedImagePath,
          activeCategories
        });

        const assignedNames = new Set<string>(classification.existingCategories);

        for (const proposal of classification.newCategories) {
          const cleanName = proposal.name.trim();
          if (!cleanName) continue;
          const existingCat = this.repos.categories.findByName(cleanName);
          if (existingCat) {
            if (existingCat.is_active) {
              categoryByLowerName.set(existingCat.name.toLowerCase(), existingCat);
              assignedNames.add(existingCat.name);
            }
          } else {
            const createdCat = this.repos.categories.create({
              name: cleanName,
              description: proposal.description,
              is_active: true
            });
            categoryByLowerName.set(createdCat.name.toLowerCase(), createdCat);
            assignedNames.add(createdCat.name);
          }
        }

        matchedNames = Array.from(assignedNames);

        if (imageHash) {
          this.repos.imageCache.upsert(imageHash, matchedNames);
        }
      }

      const categoryIds: number[] = [];
      for (const name of matchedNames) {
        let match = categoryByLowerName.get(name.toLowerCase());
        if (!match) {
          const existingCat = this.repos.categories.findByName(name);
          if (existingCat && existingCat.is_active) {
            match = existingCat;
          } else if (!existingCat && cacheHit) {
            match = this.repos.categories.create({ name, description: "", is_active: true });
          }
        }
        if (match) {
          categoryIds.push(match.id);
        }
      }

      this.repos.items.attachCategories(createdItem.id, categoryIds);
      const processedAt = new Date().toISOString();
      this.repos.items.updateStatus(createdItem.id, "done", processedAt);

      const finalCategories = this.repos.items.getCategoryNamesForItem(createdItem.id);
      return {
        item: {
          ...createdItem,
          processed_at: processedAt,
          status: "done",
          contact_display_name: contact.display_name,
          contact_whatsapp_name: contact.whatsapp_match_name,
          image_url: savedImagePath ? `/uploads/${path.basename(savedImagePath)}` : null,
          categories: finalCategories
        },
        matched_categories: finalCategories,
        cache_hit: cacheHit,
        correlated_context_used: correlatedTexts.length > 0
      };
    } catch (error) {
      this.repos.items.updateStatus(createdItem.id, "failed", new Date().toISOString());
      throw error;
    }
  }

  private resolveItemType(requested: ItemType, hasImage: boolean, text: string | null): ItemType {
    const hasText = Boolean(text?.trim());
    if (hasImage && hasText) return "image_with_caption";
    if (hasImage) return "image";
    if (hasText) return "text";
    return requested;
  }

  private normalizeIsoTimestamp(value: string): string {
    const numeric = Number(value);
    if (Number.isFinite(numeric) && numeric > 1_000_000_000 && numeric < 10_000_000_000) {
      return new Date(numeric * 1000).toISOString();
    }
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) {
      return new Date(parsed).toISOString();
    }
    return new Date().toISOString();
  }
}
