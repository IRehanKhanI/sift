import { create } from "zustand";
import {
  clearBackendUrlOverride,
  DEFAULT_GEMINI_MODEL,
  detectDefaultBackendUrl,
  loadBackendUrlState,
  loadGeminiApiKeyOverride,
  loadGeminiModel,
  loadGuideDismissed,
  saveBackendUrl,
  saveGeminiApiKeyOverride,
  saveGeminiModel,
  saveGuideDismissed
} from "../storage/settingsStorage";
import type { DateRangePreset, GeminiModelId } from "../types";

const initialAutoUrl = detectDefaultBackendUrl();

interface SiftStoreState {
  backendUrl: string;
  detectedBackendUrl: string;
  isManualBackendUrl: boolean;
  geminiModel: GeminiModelId;
  geminiApiKeyOverride: string;
  guideDismissed: boolean;
  hydrated: boolean;
  datePreset: DateRangePreset;
  selectedContactId: number | null;
  selectedSlipDate: string | null;
  needsReviewOnly: boolean;
  hydrate: () => Promise<void>;
  setBackendUrl: (url: string) => Promise<string>;
  resetBackendUrlToAuto: () => Promise<string>;
  setGeminiModel: (model: GeminiModelId) => Promise<GeminiModelId>;
  setGeminiApiKeyOverride: (apiKey: string) => Promise<string>;
  setGuideDismissed: (dismissed: boolean) => Promise<boolean>;
  setDatePreset: (preset: DateRangePreset) => void;
  setSelectedContactId: (contactId: number | null) => void;
  setSelectedSlipDate: (slipDate: string | null) => void;
  setNeedsReviewOnly: (enabled: boolean) => void;
}

export const useSiftStore = create<SiftStoreState>((set) => ({
  backendUrl: initialAutoUrl,
  detectedBackendUrl: initialAutoUrl,
  isManualBackendUrl: false,
  geminiModel: DEFAULT_GEMINI_MODEL,
  geminiApiKeyOverride: "",
  guideDismissed: false,
  hydrated: false,
  datePreset: "today",
  selectedContactId: null,
  selectedSlipDate: null,
  needsReviewOnly: false,

  hydrate: async () => {
    const [urlState, model, apiKey, guideDismissed] = await Promise.all([
      loadBackendUrlState(),
      loadGeminiModel(),
      loadGeminiApiKeyOverride(),
      loadGuideDismissed()
    ]);
    set({
      backendUrl: urlState.url,
      detectedBackendUrl: urlState.autoUrl,
      isManualBackendUrl: urlState.isManualOverride,
      geminiModel: model,
      geminiApiKeyOverride: apiKey,
      guideDismissed,
      hydrated: true
    });
  },

  setBackendUrl: async (url: string) => {
    const saved = await saveBackendUrl(url);
    set({ backendUrl: saved, isManualBackendUrl: true });
    return saved;
  },

  resetBackendUrlToAuto: async () => {
    const autoUrl = await clearBackendUrlOverride();
    set({
      backendUrl: autoUrl,
      detectedBackendUrl: autoUrl,
      isManualBackendUrl: false
    });
    return autoUrl;
  },

  setGeminiModel: async (model: GeminiModelId) => {
    const saved = await saveGeminiModel(model);
    set({ geminiModel: saved });
    return saved;
  },

  setGeminiApiKeyOverride: async (apiKey: string) => {
    const saved = await saveGeminiApiKeyOverride(apiKey);
    set({ geminiApiKeyOverride: saved });
    return saved;
  },

  setGuideDismissed: async (dismissed: boolean) => {
    const saved = await saveGuideDismissed(dismissed);
    set({ guideDismissed: saved });
    return saved;
  },

  setDatePreset: (datePreset: DateRangePreset) => set({ datePreset }),
  setSelectedContactId: (selectedContactId: number | null) => set({ selectedContactId }),
  setSelectedSlipDate: (selectedSlipDate: string | null) => set({ selectedSlipDate }),
  setNeedsReviewOnly: (needsReviewOnly: boolean) => set({ needsReviewOnly })
}));
