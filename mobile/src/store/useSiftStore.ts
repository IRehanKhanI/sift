import { create } from "zustand";
import {
  DEFAULT_BACKEND_URL,
  DEFAULT_OPENAI_MODEL,
  loadBackendUrl,
  loadOpenAIApiKeyOverride,
  loadOpenAIModel,
  loadStaticMode,
  saveBackendUrl,
  saveOpenAIApiKeyOverride,
  saveOpenAIModel,
  saveStaticMode
} from "../storage/settingsStorage";
import type { DateRangePreset, OpenAIModelId } from "../types";

interface SiftStoreState {
  backendUrl: string;
  openaiModel: OpenAIModelId;
  openaiApiKeyOverride: string;
  staticMode: boolean;
  hydrated: boolean;
  datePreset: DateRangePreset;
  selectedContactId: number | null;
  hydrate: () => Promise<void>;
  setBackendUrl: (url: string) => Promise<string>;
  setOpenAIModel: (model: OpenAIModelId) => Promise<OpenAIModelId>;
  setOpenAIApiKeyOverride: (apiKey: string) => Promise<string>;
  setStaticMode: (enabled: boolean) => Promise<boolean>;
  setDatePreset: (preset: DateRangePreset) => void;
  setSelectedContactId: (contactId: number | null) => void;
}

export const useSiftStore = create<SiftStoreState>((set) => ({
  backendUrl: DEFAULT_BACKEND_URL,
  openaiModel: DEFAULT_OPENAI_MODEL,
  openaiApiKeyOverride: "",
  staticMode: false,
  hydrated: false,
  datePreset: "today",
  selectedContactId: null,

  hydrate: async () => {
    const [url, model, apiKey, staticMode] = await Promise.all([
      loadBackendUrl(),
      loadOpenAIModel(),
      loadOpenAIApiKeyOverride(),
      loadStaticMode()
    ]);
    set({
      backendUrl: url,
      openaiModel: model,
      openaiApiKeyOverride: apiKey,
      staticMode,
      hydrated: true
    });
  },

  setBackendUrl: async (url: string) => {
    const saved = await saveBackendUrl(url);
    set({ backendUrl: saved });
    return saved;
  },

  setOpenAIModel: async (model: OpenAIModelId) => {
    const saved = await saveOpenAIModel(model);
    set({ openaiModel: saved });
    return saved;
  },

  setOpenAIApiKeyOverride: async (apiKey: string) => {
    const saved = await saveOpenAIApiKeyOverride(apiKey);
    set({ openaiApiKeyOverride: saved });
    return saved;
  },

  setStaticMode: async (enabled: boolean) => {
    const saved = await saveStaticMode(enabled);
    set({ staticMode: saved });
    return saved;
  },

  setDatePreset: (datePreset: DateRangePreset) => set({ datePreset }),
  setSelectedContactId: (selectedContactId: number | null) => set({ selectedContactId })
}));
