import React, { useEffect, useState } from "react";
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View
} from "react-native";
import { useMutation, useQuery } from "@tanstack/react-query";
import { siftApi } from "../api/client";
import { FilterChip } from "../components/FilterChip";
import { PrimaryButton } from "../components/PrimaryButton";
import { StatusPill } from "../components/StatusPill";
import { normalizeBaseUrl } from "../storage/settingsStorage";
import { useSiftStore } from "../store/useSiftStore";
import { colors, radii, spacing, touchTargetMin, typography } from "../theme/tokens";
import type { AIProviderMode, OpenAIModelId } from "../types";

const MODEL_OPTIONS: OpenAIModelId[] = ["gpt-6-luna", "gpt-6.2-sol"];

export function SettingsScreen() {
  const backendUrl = useSiftStore((s) => s.backendUrl);
  const staticMode = useSiftStore((s) => s.staticMode);
  const setStaticMode = useSiftStore((s) => s.setStaticMode);
  const openaiModel = useSiftStore((s) => s.openaiModel);
  const openaiApiKeyOverride = useSiftStore((s) => s.openaiApiKeyOverride);
  const saveBackendUrl = useSiftStore((s) => s.setBackendUrl);
  const saveModel = useSiftStore((s) => s.setOpenAIModel);
  const saveApiKeyOverride = useSiftStore((s) => s.setOpenAIApiKeyOverride);

  const [urlInput, setUrlInput] = useState(backendUrl);
  const [freeKeyInput, setFreeKeyInput] = useState("");
  const [apiKeyInput, setApiKeyInput] = useState(openaiApiKeyOverride);
  const [savingUrl, setSavingUrl] = useState(false);
  const [testingUrl, setTestingUrl] = useState(false);
  const [savingAi, setSavingAi] = useState(false);
  const [aiStatus, setAiStatus] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    setUrlInput(backendUrl);
  }, [backendUrl]);

  useEffect(() => {
    setApiKeyInput(openaiApiKeyOverride);
  }, [openaiApiKeyOverride]);

  const healthQuery = useQuery({
    queryKey: ["health", backendUrl],
    queryFn: () => siftApi.getHealth(backendUrl),
    retry: 1
  });

  const aiSettingsQuery = useQuery({
    queryKey: ["ai-settings", backendUrl],
    queryFn: () => siftApi.getAISettings(backendUrl),
    retry: 1
  });

  const whatsappQuery = useQuery({
    queryKey: ["whatsapp-status", backendUrl],
    queryFn: () => siftApi.getWhatsAppStatus(backendUrl),
    retry: 1,
    refetchInterval: (query) => {
      const state = query.state.data?.state;
      return state === "qr_ready" || state === "connecting" ? 3000 : 12000;
    }
  });

  const logoutMutation = useMutation({
    mutationFn: () => siftApi.logoutWhatsApp(backendUrl),
    onSuccess: () => {
      void whatsappQuery.refetch();
      void healthQuery.refetch();
    }
  });

  const aiMode: AIProviderMode = aiSettingsQuery.data?.provider ?? "free";

  const handleSwitchProvider = async (nextProvider: AIProviderMode) => {
    setAiStatus(null);
    setSavingAi(true);
    try {
      const updated = await siftApi.updateAISettings(backendUrl, { provider: nextProvider });
      setAiStatus(
        nextProvider === "free"
          ? updated.local_fallback_active
            ? "Switched to Free (Local keyword fallback — no key required)."
            : `Switched to Free (${updated.free_model}).`
          : `Switched to Paid OpenAI (${updated.paid_model}).`
      );
      void aiSettingsQuery.refetch();
      void healthQuery.refetch();
    } catch (error) {
      setAiStatus(error instanceof Error ? error.message : "Could not switch AI provider.");
    } finally {
      setSavingAi(false);
    }
  };

  const handleSelectPaidModel = async (model: OpenAIModelId) => {
    await saveModel(model);
    try {
      await siftApi.updateAISettings(backendUrl, { paid_model: model });
      setAiStatus(`Paid model set to ${model}.`);
      void aiSettingsQuery.refetch();
      void healthQuery.refetch();
    } catch {
      setAiStatus(`Saved ${model} locally.`);
    }
  };

  const handleSaveFreeKey = async () => {
    setSavingAi(true);
    setAiStatus(null);
    try {
      const updated = await siftApi.updateAISettings(backendUrl, {
        provider: "free",
        free_api_key: freeKeyInput.trim()
      });
      setFreeKeyInput("");
      setAiStatus(
        updated.has_free_key
          ? `Free key saved. Using ${updated.free_model}.`
          : "Cleared free key. Using local keyword fallback."
      );
      void aiSettingsQuery.refetch();
      void healthQuery.refetch();
    } catch (error) {
      setAiStatus(error instanceof Error ? error.message : "Could not save free key.");
    } finally {
      setSavingAi(false);
    }
  };

  const handleSavePaidKey = async () => {
    setSavingAi(true);
    setAiStatus(null);
    try {
      const savedLocal = await saveApiKeyOverride(apiKeyInput);
      setApiKeyInput(savedLocal);
      await siftApi.updateAISettings(backendUrl, {
        paid_api_key: savedLocal
      });
      setAiStatus(savedLocal ? "Paid OpenAI key saved securely." : "Cleared OpenAI key.");
      void aiSettingsQuery.refetch();
      void healthQuery.refetch();
    } catch (error) {
      setAiStatus(error instanceof Error ? error.message : "Could not save OpenAI key.");
    } finally {
      setSavingAi(false);
    }
  };

  const handleSaveUrl = async () => {
    setSavingUrl(true);
    setTestResult(null);
    try {
      const saved = await saveBackendUrl(urlInput);
      setUrlInput(saved);
      setTestResult({ ok: true, message: `Saved ${saved}` });
      void healthQuery.refetch();
      void aiSettingsQuery.refetch();
      void whatsappQuery.refetch();
    } finally {
      setSavingUrl(false);
    }
  };

  const handleTestConnection = async () => {
    setTestingUrl(true);
    setTestResult(null);
    try {
      const target = normalizeBaseUrl(urlInput);
      const health = await siftApi.getHealth(target);
      setTestResult({
        ok: true,
        message: `Connected (${health.model}) · ${health.item_count} total items`
      });
    } catch (error) {
      setTestResult({
        ok: false,
        message: error instanceof Error ? error.message : "Could not reach server."
      });
    } finally {
      setTestingUrl(false);
    }
  };

  const confirmUnlink = () => {
    Alert.alert(
      "Unlink WhatsApp?",
      "This resets the saved Baileys session on the server and generates a new QR code.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Unlink",
          style: "destructive",
          onPress: () => logoutMutation.mutate()
        }
      ]
    );
  };

  const wa = whatsappQuery.data;
  const waState = wa?.state ?? "disconnected";
  const waTone =
    waState === "connected"
      ? "active"
      : waState === "qr_ready" || waState === "connecting"
        ? "warning"
        : "error";
  const waLabel =
    waState === "connected"
      ? "Connected"
      : waState === "qr_ready"
        ? "QR Ready"
        : waState === "connecting"
          ? "Connecting"
          : "Disconnected";

  const aiSnapshot = aiSettingsQuery.data;

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "android" ? "height" : undefined}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={
              healthQuery.isRefetching ||
              whatsappQuery.isRefetching ||
              aiSettingsQuery.isRefetching
            }
            onRefresh={() => {
              void healthQuery.refetch();
              void whatsappQuery.refetch();
              void aiSettingsQuery.refetch();
            }}
            colors={[colors.accent]}
            tintColor={colors.accent}
          />
        }
      >
        <Text style={styles.sectionHeader}>PREVIEW & DEMO MODE</Text>
        <View style={styles.cardPadded}>
          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <Text style={styles.rowTitle}>Static Handwritten Notes</Text>
              <Text style={styles.monoHint}>
                Shows bundled handwritten note images & sample counts without needing the server.
              </Text>
            </View>
            <Switch
              value={staticMode}
              onValueChange={(value) => void setStaticMode(value)}
              trackColor={{ false: colors.borderStrong, true: colors.accent }}
              thumbColor={colors.surface}
              accessibilityLabel="Toggle static demo mode"
            />
          </View>
        </View>

        <Text style={styles.sectionHeader}>WHATSAPP LINK STATUS</Text>
        <View style={styles.cardPadded}>
          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <Text style={styles.rowTitle}>Personal WhatsApp (Baileys)</Text>
              <Text style={styles.monoHint}>
                {waState === "connected" && wa?.phone_number
                  ? `Linked to +${wa.phone_number}`
                  : waState === "qr_ready"
                    ? "Scan this QR in WhatsApp → Linked Devices"
                    : whatsappQuery.isError
                      ? "Backend unreachable"
                      : wa?.last_error ?? "Waiting for server connection"}
              </Text>
            </View>
            <StatusPill label={waLabel} tone={waTone} />
          </View>

          {waState === "qr_ready" && wa?.qr_data_url ? (
            <View style={styles.qrBox}>
              <Image
                source={{ uri: wa.qr_data_url }}
                style={styles.qrImage}
                resizeMode="contain"
                accessibilityLabel="WhatsApp linking QR code"
              />
            </View>
          ) : null}

          <View style={styles.buttonRow}>
            <View style={styles.flex}>
              <PrimaryButton
                label="Refresh Status"
                onPress={() => void whatsappQuery.refetch()}
                variant="secondary"
              />
            </View>
            <View style={styles.flex}>
              <PrimaryButton
                label="Unlink / New QR"
                onPress={confirmUnlink}
                variant="danger"
                loading={logoutMutation.isPending}
                disabled={whatsappQuery.isError}
              />
            </View>
          </View>
        </View>

        <Text style={styles.sectionHeader}>AI PROVIDER (FREE / PAID)</Text>
        <View style={styles.cardPadded}>
          <View style={styles.rowBetween}>
            <Text style={styles.fieldLabel}>Active Mode</Text>
            <StatusPill
              label={
                aiMode === "paid"
                  ? "Paid OpenAI"
                  : aiSnapshot?.local_fallback_active
                    ? "Free · Local Fallback"
                    : "Free · Gemini Vision"
              }
              tone={aiMode === "paid" ? "active" : "warning"}
            />
          </View>

          <View style={styles.chipRow}>
            <FilterChip
              label="Free (Gemini / Local)"
              selected={aiMode === "free"}
              onPress={() => void handleSwitchProvider("free")}
            />
            <FilterChip
              label="Paid (OpenAI)"
              selected={aiMode === "paid"}
              onPress={() => void handleSwitchProvider("paid")}
            />
          </View>

          <Text style={styles.monoHint}>
            Active backend engine: {aiSnapshot?.active_model ?? healthQuery.data?.model ?? "unknown"}
          </Text>

          {aiMode === "free" ? (
            <>
              <Text style={[styles.fieldLabel, styles.spacedTop]}>
                Free Gemini API Key (optional)
              </Text>
              <TextInput
                value={freeKeyInput}
                onChangeText={setFreeKeyInput}
                style={styles.input}
                placeholder={
                  aiSnapshot?.has_free_key
                    ? "Key saved on server (paste to replace)"
                    : "Leave empty for zero-key local fallback"
                }
                placeholderTextColor={colors.inkTertiary}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
              />
              <View style={styles.singleAction}>
                <PrimaryButton
                  label="Save Free Key"
                  onPress={() => void handleSaveFreeKey()}
                  variant="secondary"
                  loading={savingAi}
                />
              </View>
            </>
          ) : (
            <>
              <Text style={[styles.fieldLabel, styles.spacedTop]}>OpenAI Model</Text>
              <View style={styles.chipRow}>
                {MODEL_OPTIONS.map((model) => (
                  <FilterChip
                    key={model}
                    label={model}
                    selected={(aiSnapshot?.paid_model ?? openaiModel) === model}
                    onPress={() => void handleSelectPaidModel(model)}
                  />
                ))}
              </View>

              <Text style={[styles.fieldLabel, styles.spacedTop]}>
                OpenAI API Key Override (Secure Store)
              </Text>
              <TextInput
                value={apiKeyInput}
                onChangeText={setApiKeyInput}
                style={styles.input}
                placeholder={
                  aiSnapshot?.has_paid_key ? "Key configured (paste to replace)" : "sk-..."
                }
                placeholderTextColor={colors.inkTertiary}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
              />
              <View style={styles.singleAction}>
                <PrimaryButton
                  label="Save OpenAI Key"
                  onPress={() => void handleSavePaidKey()}
                  variant="secondary"
                  loading={savingAi}
                />
              </View>
            </>
          )}

          {aiStatus ? <Text style={styles.aiStatusText}>{aiStatus}</Text> : null}
        </View>

        <Text style={styles.sectionHeader}>DEVELOPER SETTINGS</Text>
        <View style={styles.cardPadded}>
          <Text style={styles.fieldLabel}>Local Backend Base URL</Text>
          <TextInput
            value={urlInput}
            onChangeText={setUrlInput}
            style={styles.input}
            placeholder="http://localhost:3000"
            placeholderTextColor={colors.inkTertiary}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />
          <Text style={styles.monoHint}>
            USB adb reverse: http://localhost:3000 · Wi-Fi: http://192.168.x.x:3000
          </Text>

          <View style={styles.buttonRow}>
            <View style={styles.flex}>
              <PrimaryButton
                label="Save URL"
                onPress={() => void handleSaveUrl()}
                loading={savingUrl}
              />
            </View>
            <View style={styles.flex}>
              <PrimaryButton
                label="Test Connection"
                onPress={() => void handleTestConnection()}
                variant="secondary"
                loading={testingUrl}
              />
            </View>
          </View>

          {testResult ? (
            <View
              style={[
                styles.resultBanner,
                testResult.ok ? styles.resultOk : styles.resultErr
              ]}
            >
              <Text
                style={[
                  styles.resultText,
                  { color: testResult.ok ? colors.accent : colors.danger }
                ]}
              >
                {testResult.message}
              </Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1
  },
  container: {
    flex: 1,
    backgroundColor: colors.canvas
  },
  content: {
    paddingBottom: spacing.xl
  },
  sectionHeader: {
    ...typography.sectionTitle,
    marginHorizontal: spacing.md,
    marginTop: spacing.lg,
    marginBottom: spacing.sm
  },
  cardPadded: {
    marginHorizontal: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm
  },
  rowTitle: {
    ...typography.rowTitle
  },
  qrBox: {
    marginTop: spacing.md,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border
  },
  qrImage: {
    width: 220,
    height: 220
  },
  buttonRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.md
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.xs
  },
  fieldLabel: {
    ...typography.label,
    color: colors.ink,
    marginBottom: spacing.xs + 2
  },
  spacedTop: {
    marginTop: spacing.md
  },
  input: {
    minHeight: touchTargetMin,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.canvas,
    color: colors.ink,
    fontSize: 15,
    fontFamily: "monospace"
  },
  monoHint: {
    ...typography.mono,
    marginTop: spacing.xs + 2
  },
  aiStatusText: {
    ...typography.bodySmall,
    color: colors.accent,
    fontWeight: "600",
    marginTop: spacing.sm + 4
  },
  singleAction: {
    marginTop: spacing.sm + 4,
    alignSelf: "flex-start"
  },
  resultBanner: {
    marginTop: spacing.md,
    padding: spacing.sm + 4,
    borderRadius: radii.sm,
    borderWidth: 1
  },
  resultOk: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accentBorder
  },
  resultErr: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.dangerBorder
  },
  resultText: {
    ...typography.bodySmall,
    fontWeight: "600"
  }
});
