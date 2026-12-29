import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { AppRepositories } from "../repositories/interfaces";
import {
  normalizePhoneNumber,
  type ClassifiedItemResult,
  type CreateSlipEntryInput,
  type ItemType,
  type SlipEntryRecord,
  type SlipParseResult
} from "../types/models";
import { CorrelationBuffer } from "./correlationBuffer";
import type { SlipParser } from "./geminiSlipParser";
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

function normalizeSlipDate(rawSlipDate: string | null, receivedAtIso: string): string | null {
  if (!rawSlipDate) return null;
  const trimmed = rawSlipDate.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const dayMatch = /^(\d{1,2})$/.exec(trimmed);
  if (dayMatch) {
    const day = Number.parseInt(dayMatch[1], 10);
    if (day >= 1 && day <= 31) {
      const refDate = new Date(receivedAtIso);
      const validRef = Number.isNaN(refDate.getTime()) ? new Date() : refDate;
      const year = validRef.getUTCFullYear();
      const month = String(validRef.getUTCMonth() + 1).padStart(2, "0");
      return `${year}-${month}-${String(day).padStart(2, "0")}`;
    }
  }
  return trimmed;
}

export class IngestionService {
  private readonly correlationBuffer: CorrelationBuffer;

  constructor(
    private readonly repos: AppRepositories,
    private readonly parser: SlipParser,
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
        const entries = this.repos.items.getSlipEntriesForItem(existing.id);
        return this.buildResult(existing, contact, categories, entries, true, false, true);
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
    const fallbackCategory =
      categoryByLowerName.get("unclear / needs review") ?? activeCategories[0] ?? null;

    let parseResult: SlipParseResult | null = null;
    let cacheHit = false;

    try {
      if (imageHash) {
        const cached = this.repos.imageCache.findByHash(imageHash);
        if (cached && cached.parsed_payload) {
          cacheHit = true;
          parseResult = cached.parsed_payload;
        }
      }

      if (!cacheHit) {
        parseResult = await this.parser.parse({
          textContent: createdItem.text_content,
          correlatedTexts,
          imagePath: savedImagePath,
          activeCategories
        });

        if (imageHash) {
          const uniqueCategoryNames = Array.from(
            new Set(
              parseResult.slips.flatMap((slip) => slip.entries.map((entry) => entry.category))
            )
          );
          this.repos.imageCache.upsert(imageHash, uniqueCategoryNames, parseResult);
        }
      }

      const entriesToInsert: CreateSlipEntryInput[] = [];
      const distinctCategoryIds = new Set<number>();

      for (const slip of parseResult?.slips ?? []) {
        const normalizedDate = normalizeSlipDate(slip.slip_date, receivedAt);
        const computedSum = slip.entries.reduce(
          (sum, entry) => sum + (Number.isFinite(entry.cost) ? entry.cost : 0),
          0
        );
        const totalMismatch =
          slip.slip_printed_or_circled_total !== null &&
          Math.abs(computedSum - slip.slip_printed_or_circled_total) > 0.01;

        for (const entry of slip.entries) {
          const matchedCategory =
            categoryByLowerName.get(entry.category.trim().toLowerCase()) ?? fallbackCategory;
          if (!matchedCategory) continue;

          distinctCategoryIds.add(matchedCategory.id);
          const isFallback = matchedCategory.name.toLowerCase() === "unclear / needs review";
          entriesToInsert.push({
            item_id: createdItem.id,
            category_id: matchedCategory.id,
            slip_ref: slip.slip_ref,
            slip_date: normalizedDate,
            raw_text: entry.raw_text,
            cost: Number.isFinite(entry.cost) ? entry.cost : 0,
            needs_review: entry.needs_review || isFallback || totalMismatch,
            slip_printed_or_circled_total: slip.slip_printed_or_circled_total
          });
        }
      }

      this.repos.items.attachCategories(createdItem.id, Array.from(distinctCategoryIds));
      const insertedEntries = this.repos.items.insertSlipEntries(entriesToInsert);
      const processedAt = new Date().toISOString();
      this.repos.items.updateStatus(createdItem.id, "done", processedAt);

      const finalCategories = this.repos.items.getCategoryNamesForItem(createdItem.id);
      return this.buildResult(
        { ...createdItem, processed_at: processedAt, status: "done" },
        contact,
        finalCategories,
        insertedEntries,
        cacheHit,
        correlatedTexts.length > 0,
        false
      );
    } catch (error) {
      this.repos.items.updateStatus(createdItem.id, "failed", new Date().toISOString());
      throw error;
    }
  }

  private buildResult(
    item: {
      id: number;
      contact_id: number;
      whatsapp_message_id: string | null;
      sender_phone: string | null;
      correlation_group_id: string | null;
      item_type: ItemType;
      text_content: string | null;
      image_path: string | null;
      image_hash: string | null;
      received_at: string;
      processed_at: string | null;
      status: "pending" | "processing" | "done" | "failed";
    },
    contact: { display_name: string; whatsapp_match_name: string } | null,
    categories: string[],
    entries: SlipEntryRecord[],
    cacheHit: boolean,
    correlatedContextUsed: boolean,
    deduplicated: boolean
  ): ClassifiedItemResult {
    const totalCost = entries.reduce((sum, entry) => sum + entry.cost, 0);
    const needsReview = entries.some((entry) => entry.needs_review);
    const slipRefs = Array.from(
      new Set(entries.map((entry) => entry.slip_ref).filter((ref): ref is string => Boolean(ref)))
    );
    const slipDates = Array.from(
      new Set(entries.map((entry) => entry.slip_date).filter((d): d is string => Boolean(d)))
    );
    const rawPreview =
      entries.length > 0
        ? entries
            .slice(0, 4)
            .map((entry) => `${entry.raw_text} - ${entry.cost}`)
            .join(", ")
        : null;

    return {
      item: {
        ...item,
        contact_display_name: contact?.display_name ?? item.sender_phone ?? "Unknown",
        contact_whatsapp_name: contact?.whatsapp_match_name ?? item.sender_phone ?? "Unknown",
        image_url: item.image_path ? `/uploads/${path.basename(item.image_path)}` : null,
        categories,
        raw_text: rawPreview,
        slip_ref: slipRefs.length > 0 ? slipRefs.join(", ") : null,
        slip_date: slipDates.length > 0 ? slipDates.join(", ") : null,
        cost: totalCost,
        needs_review: needsReview,
        entry_count: entries.length,
        entries
      },
      matched_categories: categories,
      extracted_entries: entries,
      cache_hit: cacheHit,
      correlated_context_used: correlatedContextUsed,
      ...(deduplicated ? { deduplicated: true } : {})
    };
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
