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

export interface ImageCacheEntry {
  sha256_hash: string;
  assigned_categories: string[];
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

export interface IngestedItemWithMeta extends IngestedItem {
  contact_display_name: string;
  contact_whatsapp_name: string;
  image_url: string | null;
  categories: string[];
}

export interface CategoryCountRow {
  category_id: number;
  category_name: string;
  category_description: string;
  count: number;
}

export interface ReportFilter {
  start_date?: string;
  end_date?: string;
  contact_id?: number;
}

export interface InAllCategoriesFilter {
  start_date?: string;
  end_date?: string;
}

export interface CategoryItemsFilter {
  start_date?: string;
  end_date?: string;
  contact_id?: number;
}

export interface ClassifiedItemResult {
  item: IngestedItemWithMeta;
  matched_categories: string[];
  cache_hit: boolean;
  correlated_context_used: boolean;
  deduplicated?: boolean;
}
