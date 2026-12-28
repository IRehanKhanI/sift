import type {
  AIProviderMode,
  AISettingsResponse,
  AllowedContact,
  Category,
  CategoryItemsResponse,
  HealthResponse,
  InAllCategoriesResponse,
  IngestedItemWithMeta,
  ReportCountsResponse,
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

function buildQuery(params: Record<string, string | number | null | undefined>): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  return parts.length > 0 ? `?${parts.join("&")}` : "";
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
      provider: AIProviderMode;
      free_base_url: string;
      free_model: string;
      free_api_key: string;
      paid_model: string;
      paid_api_key: string;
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

  logoutWhatsApp(baseUrl: string): Promise<{ status: string; whatsapp: WhatsAppStatusResponse }> {
    return requestJson<{ status: string; whatsapp: WhatsAppStatusResponse }>(
      baseUrl,
      "/api/whatsapp/logout",
      { method: "POST" }
    );
  },

  getCounts(
    baseUrl: string,
    filters: { start_date?: string; end_date?: string; contact_id?: number | null }
  ): Promise<ReportCountsResponse> {
    const query = buildQuery(filters);
    return requestJson<ReportCountsResponse>(baseUrl, `/api/reports/counts${query}`);
  },

  getInAllCategories(
    baseUrl: string,
    filters: { start_date?: string; end_date?: string }
  ): Promise<InAllCategoriesResponse> {
    const query = buildQuery(filters);
    return requestJson<InAllCategoriesResponse>(baseUrl, `/api/reports/in-all-categories${query}`);
  },

  getAllReportItems(
    baseUrl: string,
    filters: { start_date?: string; end_date?: string; contact_id?: number | null }
  ): Promise<{ count: number; items: IngestedItemWithMeta[] }> {
    const query = buildQuery(filters);
    return requestJson<{ count: number; items: IngestedItemWithMeta[] }>(
      baseUrl,
      `/api/reports/items${query}`
    );
  },

  searchReportItems(
    baseUrl: string,
    q: string,
    filters: { start_date?: string; end_date?: string; contact_id?: number | null }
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
    filters: { start_date?: string; end_date?: string; contact_id?: number | null }
  ): Promise<CategoryItemsResponse> {
    const query = buildQuery(filters);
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
  }
};
