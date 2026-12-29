import type {
  AISettingsResponse,
  AllowedContact,
  Category,
  CategoryItemsResponse,
  GeminiModelId,
  HealthResponse,
  InAllCategoriesResponse,
  IngestedItemWithMeta,
  ReportCountsResponse,
  SlipEntryRecord,
  WhatsAppContactItem,
  WhatsAppStatusResponse
} from "../types";

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function requestJson<T>(baseUrl: string, path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {})
      },
      signal: controller.signal
    });

    if (response.status === 204) {
      return undefined as T;
    }

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const message =
        payload && typeof payload === "object" && "message" in payload
          ? String((payload as { message: unknown }).message)
          : `Request failed with status ${response.status}.`;
      throw new ApiError(message, response.status);
    }

    return payload as T;
  } finally {
    clearTimeout(timeout);
  }
}

function buildQuery(params: Record<string, string | number | boolean | null | undefined>): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "" || value === false) continue;
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  return parts.length > 0 ? `?${parts.join("&")}` : "";
}

export interface ReportQueryParams {
  start_date?: string;
  end_date?: string;
  contact_id?: number | null;
  slip_date?: string | null;
  needs_review?: boolean;
}

export const siftApi = {
  getHealth(baseUrl: string): Promise<HealthResponse> {
    return requestJson<HealthResponse>(baseUrl, "/health");
  },

  getAISettings(baseUrl: string): Promise<AISettingsResponse> {
    return requestJson<AISettingsResponse>(baseUrl, "/api/ai/settings");
  },

  updateAISettings(
    baseUrl: string,
    payload: Partial<{
      model: GeminiModelId;
      api_key: string;
    }>
  ): Promise<AISettingsResponse> {
    return requestJson<AISettingsResponse>(baseUrl, "/api/ai/settings", {
      method: "PATCH",
      body: JSON.stringify(payload)
    });
  },

  getWhatsAppStatus(baseUrl: string): Promise<WhatsAppStatusResponse> {
    return requestJson<WhatsAppStatusResponse>(baseUrl, "/api/whatsapp/status");
  },

  requestWhatsAppPairingCode(
    baseUrl: string,
    phoneNumber: string
  ): Promise<{ pairingCode: string }> {
    return requestJson<{ pairingCode: string }>(baseUrl, "/api/whatsapp/pair", {
      method: "POST",
      body: JSON.stringify({ phoneNumber })
    });
  },

  listWhatsAppContacts(
    baseUrl: string,
    search?: string
  ): Promise<{ contacts: WhatsAppContactItem[] }> {
    const query = buildQuery({ search });
    return requestJson<{ contacts: WhatsAppContactItem[] }>(
      baseUrl,
      `/api/whatsapp/contacts${query}`
    );
  },

  syncWhatsAppContacts(
    baseUrl: string
  ): Promise<{ count: number; contacts: WhatsAppContactItem[] }> {
    return requestJson<{ count: number; contacts: WhatsAppContactItem[] }>(
      baseUrl,
      "/api/whatsapp/contacts/sync",
      { method: "POST" }
    );
  },

  selectWhatsAppContacts(
    baseUrl: string,
    payload: { phoneNumbers: string[] } | { phoneNumber: string; displayName?: string }
  ): Promise<{ count: number; contacts: AllowedContact[] }> {
    return requestJson<{ count: number; contacts: AllowedContact[] }>(
      baseUrl,
      "/api/whatsapp/contacts/select",
      {
        method: "POST",
        body: JSON.stringify(payload)
      }
    );
  },

  logoutWhatsApp(baseUrl: string): Promise<{ status: string; whatsapp: WhatsAppStatusResponse }> {
    return requestJson<{ status: string; whatsapp: WhatsAppStatusResponse }>(
      baseUrl,
      "/api/whatsapp/logout",
      { method: "POST" }
    );
  },

  getCounts(baseUrl: string, filters: ReportQueryParams): Promise<ReportCountsResponse> {
    const query = buildQuery({ ...filters });
    return requestJson<ReportCountsResponse>(baseUrl, `/api/reports/counts${query}`);
  },

  getInAllCategories(
    baseUrl: string,
    filters: ReportQueryParams
  ): Promise<InAllCategoriesResponse> {
    const query = buildQuery({ ...filters });
    return requestJson<InAllCategoriesResponse>(baseUrl, `/api/reports/in-all-categories${query}`);
  },

  getAllReportItems(
    baseUrl: string,
    filters: ReportQueryParams
  ): Promise<{ count: number; items: IngestedItemWithMeta[] }> {
    const query = buildQuery({ ...filters });
    return requestJson<{ count: number; items: IngestedItemWithMeta[] }>(
      baseUrl,
      `/api/reports/items${query}`
    );
  },

  searchReportItems(
    baseUrl: string,
    q: string,
    filters: ReportQueryParams
  ): Promise<{ query: string; count: number; items: IngestedItemWithMeta[] }> {
    const query = buildQuery({ q, ...filters });
    return requestJson<{ query: string; count: number; items: IngestedItemWithMeta[] }>(
      baseUrl,
      `/api/reports/search${query}`
    );
  },

  getCategoryItems(
    baseUrl: string,
    categoryId: number,
    filters: ReportQueryParams
  ): Promise<CategoryItemsResponse> {
    const query = buildQuery({ ...filters });
    return requestJson<CategoryItemsResponse>(baseUrl, `/api/categories/${categoryId}/items${query}`);
  },

  listContacts(baseUrl: string): Promise<{ contacts: AllowedContact[] }> {
    return requestJson<{ contacts: AllowedContact[] }>(baseUrl, "/api/contacts");
  },

  createContact(
    baseUrl: string,
    payload: {
      display_name: string;
      phone_number: string;
      whatsapp_match_name?: string;
      is_active?: boolean;
    }
  ): Promise<{ contact: AllowedContact }> {
    return requestJson<{ contact: AllowedContact }>(baseUrl, "/api/contacts", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  updateContact(
    baseUrl: string,
    id: number,
    payload: Partial<{
      display_name: string;
      phone_number: string;
      whatsapp_match_name: string;
      is_active: boolean;
    }>
  ): Promise<{ contact: AllowedContact }> {
    return requestJson<{ contact: AllowedContact }>(baseUrl, `/api/contacts/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    });
  },

  deleteContact(baseUrl: string, id: number): Promise<void> {
    return requestJson<void>(baseUrl, `/api/contacts/${id}`, {
      method: "DELETE"
    });
  },

  listCategories(baseUrl: string): Promise<{ categories: Category[] }> {
    return requestJson<{ categories: Category[] }>(baseUrl, "/api/categories");
  },

  createCategory(
    baseUrl: string,
    payload: { name: string; description?: string; is_active?: boolean }
  ): Promise<{ category: Category }> {
    return requestJson<{ category: Category }>(baseUrl, "/api/categories", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  updateCategory(
    baseUrl: string,
    id: number,
    payload: Partial<{ name: string; description: string; is_active: boolean }>
  ): Promise<{ category: Category }> {
    return requestJson<{ category: Category }>(baseUrl, `/api/categories/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    });
  },

  deleteCategory(baseUrl: string, id: number): Promise<void> {
    return requestJson<void>(baseUrl, `/api/categories/${id}`, {
      method: "DELETE"
    });
  },

  updateSlipEntry(
    baseUrl: string,
    entryId: number,
    payload: Partial<{
      raw_text: string;
      category_id: number;
      cost: number;
      slip_ref: string | null;
      slip_date: string | null;
      needs_review: boolean;
    }>
  ): Promise<{ entry: SlipEntryRecord }> {
    return requestJson<{ entry: SlipEntryRecord }>(baseUrl, `/api/entries/${entryId}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    });
  },

  resolveItemEntries(
    baseUrl: string,
    itemId: number,
    slipRef?: string | null
  ): Promise<{ item_id: number; resolved_count: number }> {
    return requestJson<{ item_id: number; resolved_count: number }>(
      baseUrl,
      `/api/entries/resolve-item/${itemId}`,
      {
        method: "POST",
        body: JSON.stringify(slipRef ? { slip_ref: slipRef } : {})
      }
    );
  }
};
