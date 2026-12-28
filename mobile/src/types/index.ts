export type DateRangePreset = "today" | "week" | "all";
export type ItemType = "image" | "text" | "image_with_caption";
export type ItemStatus = "pending" | "processing" | "done" | "failed";
export type WhatsAppConnectionState = "connected" | "connecting" | "qr_ready" | "disconnected";
export type OpenAIModelId = "gpt-6-luna" | "gpt-6.2-sol";
export type AIProviderMode = "free" | "paid";

export interface AISettingsResponse {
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

export interface HealthResponse {
  status: string;
  timestamp: string;
  item_count: number;
  today_count: number;
  active_categories: number;
  model: string;
  ai_provider?: AIProviderMode;
  local_fallback_active?: boolean;
  whatsapp_state: WhatsAppConnectionState;
  whatsapp_phone: string | null;
}

export interface WhatsAppStatusResponse {
  state: WhatsAppConnectionState;
  phone_number: string | null;
  qr: string | null;
  qr_data_url: string | null;
  last_error: string | null;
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

export interface CategoryCountRow {
  category_id: number;
  category_name: string;
  category_description: string;
  count: number;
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
  local_image?: number;
  categories: string[];
}

export interface ReportCountsResponse {
  active_category_count: number;
  counts: CategoryCountRow[];
  filters: {
    start_date: string | null;
    end_date: string | null;
    contact_id: number | null;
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
  items: IngestedItemWithMeta[];
}
