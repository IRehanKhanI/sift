export type DateRangePreset = "today" | "week" | "all";
export type ItemType = "image" | "text" | "image_with_caption";
export type ItemStatus = "pending" | "processing" | "done" | "failed";
export type WhatsAppConnectionState =
  | "connected"
  | "connecting"
  | "qr_ready"
  | "awaiting_pairing_code"
  | "disconnected";
export type GeminiModelId =
  | "gemini-3.8-flash"
  | "gemini-4-hydrogen"
  | "gemini-3.5-flash-lite"
  | "gemini-3.1-flash-lite";

export interface AISettingsResponse {
  model: GeminiModelId;
  allowed_models: GeminiModelId[];
  has_api_key: boolean;
  api_key_source: "override" | "env" | "none";
}

export interface HealthResponse {
  status: string;
  timestamp: string;
  item_count: number;
  today_count: number;
  active_categories: number;
  model: string;
  has_gemini_key?: boolean;
  whatsapp_state: WhatsAppConnectionState;
  whatsapp_phone: string | null;
}

export interface WhatsAppStatusResponse {
  status: WhatsAppConnectionState;
  pairingCode: string | null;
  qrCode: string | null;
  qr_data_url: string | null;
  linkedPhone: string | null;
  last_error: string | null;
}

export interface WhatsAppContactItem {
  jid: string;
  phone_number: string;
  name: string | null;
  notify_name: string | null;
  updated_at: string;
  is_allowed: boolean;
}

export interface AllowedContact {
  id: number;
  display_name: string;
  whatsapp_match_name: string;
  phone_number: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Category {
  id: number;
  name: string;
  description: string;
  is_active: boolean;
  created_at: string;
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

export interface IngestedItemWithMeta {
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

export interface ReportCountsResponse {
  active_category_count: number;
  counts: CategoryCountRow[];
  grand_total: ReportGrandTotal;
  available_slip_dates: string[];
  filters: {
    start_date: string | null;
    end_date: string | null;
    contact_id: number | null;
    slip_date: string | null;
    needs_review: boolean | null;
  };
}

export interface InAllCategoriesResponse {
  active_category_count: number;
  count: number;
  items: IngestedItemWithMeta[];
}

export interface CategoryItemsResponse {
  category: Category;
  count: number;
  total_cost: number;
  items: SlipEntryWithItemMeta[];
}
