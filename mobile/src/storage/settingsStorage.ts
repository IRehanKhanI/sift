import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import type { OpenAIModelId } from "../types";

const KEY_BACKEND_URL = "sift.backend_url";
const KEY_OPENAI_MODEL = "sift.openai_model";
const KEY_OPENAI_API_KEY = "sift_openai_api_key_override";
const KEY_STATIC_MODE = "sift.static_demo_mode";

export const DEFAULT_BACKEND_URL = "http://localhost:3000";
export const DEFAULT_OPENAI_MODEL: OpenAIModelId = "gpt-6-luna";

export function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) {
    return DEFAULT_BACKEND_URL;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `http://${trimmed}`;
}

export async function loadBackendUrl(): Promise<string> {
  const stored = await AsyncStorage.getItem(KEY_BACKEND_URL);
  if (!stored) {
    return DEFAULT_BACKEND_URL;
  }
  return normalizeBaseUrl(stored);
}

export async function saveBackendUrl(raw: string): Promise<string> {
  const normalized = normalizeBaseUrl(raw);
  await AsyncStorage.setItem(KEY_BACKEND_URL, normalized);
  return normalized;
}

export async function loadOpenAIModel(): Promise<OpenAIModelId> {
  const stored = await AsyncStorage.getItem(KEY_OPENAI_MODEL);
  if (stored === "gpt-6.2-sol") {
    return "gpt-6.2-sol";
  }
  return DEFAULT_OPENAI_MODEL;
}

export async function saveOpenAIModel(model: OpenAIModelId): Promise<OpenAIModelId> {
  await AsyncStorage.setItem(KEY_OPENAI_MODEL, model);
  return model;
}

export async function loadOpenAIApiKeyOverride(): Promise<string> {
  try {
    const stored = await SecureStore.getItemAsync(KEY_OPENAI_API_KEY);
    return stored ?? "";
  } catch {
    return "";
  }
}

export async function saveOpenAIApiKeyOverride(apiKey: string): Promise<string> {
  const cleaned = apiKey.trim();
  if (!cleaned) {
    await SecureStore.deleteItemAsync(KEY_OPENAI_API_KEY);
    return "";
  }
  await SecureStore.setItemAsync(KEY_OPENAI_API_KEY, cleaned);
  return cleaned;
}

export async function loadStaticMode(): Promise<boolean> {
  const stored = await AsyncStorage.getItem(KEY_STATIC_MODE);
  return stored === "true";
}

export async function saveStaticMode(enabled: boolean): Promise<boolean> {
  await AsyncStorage.setItem(KEY_STATIC_MODE, enabled ? "true" : "false");
  return enabled;
}
