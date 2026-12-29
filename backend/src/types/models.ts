export type ItemType = "image" | "text" | "image_with_caption";
export type ItemStatus = "pending" | "processing" | "done" | "failed";

export function normalizePhoneNumber(raw: string): string {
  return raw.replace(/[^\d]/g, "");
}

export interface AllowedContact {
  id: number;
  display_name: string;
  whatsapp_match_name: string;
  phone_number: string | null;
  is_active: boolean;
  created_at: string;
}

export interface CreateContactInput {
  display_name: string;
  phone_number: string;
  whatsapp_match_name?: string;
  is_active?: boolean;
}

export interface UpdateContactInput {
  display_name?: string;
  phone_number?: string;
  whatsapp_match_name?: string;
  is_active?: boolean;
}

export interface UpsertWhatsAppContactInput {
  jid: string;
  phone_number: string;
  name?: string | null;
  notify_name?: string | null;
}

export interface WhatsAppContact {
  jid: string;
  phone_number: string;
  name: string | null;
  notify_name: string | null;
  updated_at: string;
}

export interface WhatsAppContactWithAllowed extends WhatsAppContact {
  is_allowed: boolean;
}

export interface Category {
  id: number;
  name: string;
  description: string;
  is_active: boolean;
  created_at: string;
}

export interface CreateCategoryInput {
  name: string;
  description?: string;
  is_active?: boolean;
}

export interface UpdateCategoryInput {
  name?: string;
  description?: string;
  is_active?: boolean;
}

export interface ParsedSlipEntry {
  raw_text: string;
  category: string;
  cost: number;
  needs_review: boolean;
}

export interface ParsedSlip {
  slip_ref: string | null;
  slip_date: string | null;
  slip_printed_or_circled_total: number | null;
  entries: ParsedSlipEntry[];
}

export interface SlipParseResult {
  slips: ParsedSlip[];
}

export interface ImageCacheEntry {
  sha256_hash: string;
  assigned_categories: string[];
  parsed_payload: SlipParseResult | null;
  created_at: string;
}

export interface IngestedItem {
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
  status: ItemStatus;
}

export interface CreateIngestedItemInput {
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
  status: ItemStatus;
}

export interface CreateSlipEntryInput {
  item_id: number;
  category_id: number;
  slip_ref: string | null;
  slip_date: string | null;
  raw_text: string;
  cost: number;
  needs_review: boolean;
  slip_printed_or_circled_total: number | null;
}

export interface UpdateSlipEntryInput {
  raw_text?: string;
  category_id?: number;
  cost?: number;
  slip_ref?: string | null;
  slip_date?: string | null;
  needs_review?: boolean;
}

export interface SlipEntryRecord {
  id: number;
  item_id: number;
  category_id: number;
  category_name: string;
  slip_ref: string | null;
  slip_date: string | null;
  raw_text: string;
  cost: number;
  needs_review: boolean;
  slip_printed_or_circled_total: number | null;
  created_at: string;
}

export interface SlipEntryWithItemMeta extends SlipEntryRecord {
  contact_id: number;
  contact_display_name: string;
  sender_phone: string | null;
  item_type: ItemType;
  text_content: string | null;
  image_url: string | null;
  received_at: string;
  categories: string[];
}

export interface IngestedItemWithMeta extends IngestedItem {
  contact_display_name: string;
  contact_whatsapp_name: string;
  image_url: string | null;
  categories: string[];
  raw_text: string | null;
  slip_ref: string | null;
  slip_date: string | null;
  cost: number;
  needs_review: boolean;
  entry_count: number;
  entries: SlipEntryRecord[];
}

export interface CategoryCountRow {
  category_id: number;
  category_name: string;
  category_description: string;
  entry_count: number;
  total_cost: number;
  needs_review_count: number;
}

export interface ReportGrandTotal {
  entry_count: number;
  total_cost: number;
  needs_review_count: number;
}

export interface ReportFilter {
  start_date?: string;
  end_date?: string;
  contact_id?: number;
  slip_date?: string;
  needs_review?: boolean;
}

export interface InAllCategoriesFilter {
  start_date?: string;
  end_date?: string;
  contact_id?: number;
  slip_date?: string;
  needs_review?: boolean;
}

export interface CategoryItemsFilter {
  start_date?: string;
  end_date?: string;
  contact_id?: number;
  slip_date?: string;
  needs_review?: boolean;
}

export interface ClassifiedItemResult {
  item: IngestedItemWithMeta;
  matched_categories: string[];
  extracted_entries: SlipEntryRecord[];
  cache_hit: boolean;
  correlated_context_used: boolean;
  deduplicated?: boolean;
}
