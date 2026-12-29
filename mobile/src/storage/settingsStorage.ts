import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import type { GeminiModelId } from "../types";

const KEY_BACKEND_URL = "sift.backend_url";
const KEY_GEMINI_MODEL = "sift.gemini_model";
const KEY_GEMINI_API_KEY = "sift_gemini_api_key_override";
const KEY_GUIDE_DISMISSED = "sift.setup_guide_dismissed";

export const FALLBACK_BACKEND_URL = "http://localhost:3000";
export const DEFAULT_GEMINI_MODEL: GeminiModelId = "gemini-3.8-flash";

export const GEMINI_MODEL_OPTIONS: GeminiModelId[] = [
  "gemini-3.8-flash",
  "gemini-4-hydrogen",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite"
];

function extractHostFromUri(uri: string | undefined): string | null {
  if (!uri) {
    return null;
  }
  const cleaned = uri.trim().replace(/^https?:\/\//i, "").replace(/^exp:\/\//i, "");
  const hostPort = cleaned.split("/")[0] ?? "";
  if (!hostPort) {
    return null;
  }
  const host = hostPort.startsWith("[")
    ? hostPort.slice(0, hostPort.indexOf("]") + 1)
    : hostPort.split(":")[0] ?? "";
  if (!host) {
    return null;
  }
  if (/\.(exp\.direct|expo\.dev|ngrok|ngrok-free\.app|trycloudflare\.com)$/i.test(host)) {
    return null;
  }
  return host;
}

export function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) {
    return detectDefaultBackendUrl();
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `http://${trimmed}`;
}

export function detectDefaultBackendUrl(): string {
  const envUrl =
    typeof process !== "undefined" && process.env
      ? process.env.EXPO_PUBLIC_BACKEND_URL?.trim()
      : undefined;
  if (envUrl) {
    return envUrl.replace(/\/+$/, "");
  }

  const hostUri = Constants.expoConfig?.hostUri;
  const host = extractHostFromUri(hostUri);
  if (host) {
    return `http://${host}:3000`;
  }

  return FALLBACK_BACKEND_URL;
}

export function getAutoDetectSource(): "env" | "expo" | "fallback" {
  const envUrl =
    typeof process !== "undefined" && process.env
      ? process.env.EXPO_PUBLIC_BACKEND_URL?.trim()
      : undefined;
  if (envUrl) {
    return "env";
  }
  if (extractHostFromUri(Constants.expoConfig?.hostUri)) {
    return "expo";
  }
  return "fallback";
}

export async function loadBackendUrlState(): Promise<{
  url: string;
  autoUrl: string;
  isManualOverride: boolean;
}> {
  const autoUrl = detectDefaultBackendUrl();
  const stored = await AsyncStorage.getItem(KEY_BACKEND_URL);
  if (!stored) {
    return { url: autoUrl, autoUrl, isManualOverride: false };
  }
  return { url: normalizeBaseUrl(stored), autoUrl, isManualOverride: true };
}

export async function saveBackendUrl(raw: string): Promise<string> {
  const normalized = normalizeBaseUrl(raw);
  await AsyncStorage.setItem(KEY_BACKEND_URL, normalized);
  return normalized;
}

export async function clearBackendUrlOverride(): Promise<string> {
  await AsyncStorage.removeItem(KEY_BACKEND_URL);
  return detectDefaultBackendUrl();
}

export async function loadGeminiModel(): Promise<GeminiModelId> {
  const stored = await AsyncStorage.getItem(KEY_GEMINI_MODEL);
  if (stored && (GEMINI_MODEL_OPTIONS as string[]).includes(stored)) {
    return stored as GeminiModelId;
  }
  return DEFAULT_GEMINI_MODEL;
}

export async function saveGeminiModel(model: GeminiModelId): Promise<GeminiModelId> {
  await AsyncStorage.setItem(KEY_GEMINI_MODEL, model);
  return model;
}

export async function loadGeminiApiKeyOverride(): Promise<string> {
  try {
    const stored = await SecureStore.getItemAsync(KEY_GEMINI_API_KEY);
    return stored ?? "";
  } catch {
    return "";
  }
}

export async function saveGeminiApiKeyOverride(apiKey: string): Promise<string> {
  const cleaned = apiKey.trim();
  if (!cleaned) {
    await SecureStore.deleteItemAsync(KEY_GEMINI_API_KEY);
    return "";
  }
  await SecureStore.setItemAsync(KEY_GEMINI_API_KEY, cleaned);
  return cleaned;
}

export async function loadGuideDismissed(): Promise<boolean> {
  const stored = await AsyncStorage.getItem(KEY_GUIDE_DISMISSED);
  return stored === "true";
}

export async function saveGuideDismissed(dismissed: boolean): Promise<boolean> {
  await AsyncStorage.setItem(KEY_GUIDE_DISMISSED, dismissed ? "true" : "false");
  return dismissed;
}
