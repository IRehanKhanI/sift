import React, { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View
} from "react-native";
import * as Clipboard from "expo-clipboard";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Surface, Text, TextInput } from "react-native-paper";
import { siftApi } from "../api/client";
import { FilterChip } from "../components/FilterChip";
import { PrimaryButton } from "../components/PrimaryButton";
import { StatusPill } from "../components/StatusPill";
import {
  GEMINI_MODEL_OPTIONS,
  getAutoDetectSource,
  normalizeBaseUrl
} from "../storage/settingsStorage";
import { useSiftStore } from "../store/useSiftStore";
import { colors, radii, spacing, typography } from "../theme/tokens";
import type { GeminiModelId } from "../types";
import type { ReportStackParamList } from "./ReportScreen";

export function SettingsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ReportStackParamList>>();
  const backendUrl = useSiftStore((s) => s.backendUrl);
  const detectedBackendUrl = useSiftStore((s) => s.detectedBackendUrl);
  const isManualBackendUrl = useSiftStore((s) => s.isManualBackendUrl);
  const geminiModel = useSiftStore((s) => s.geminiModel);
  const geminiApiKeyOverride = useSiftStore((s) => s.geminiApiKeyOverride);
  const guideDismissed = useSiftStore((s) => s.guideDismissed);
  const saveBackendUrl = useSiftStore((s) => s.setBackendUrl);
  const resetBackendUrlToAuto = useSiftStore((s) => s.resetBackendUrlToAuto);
  const saveModel = useSiftStore((s) => s.setGeminiModel);
  const saveApiKeyOverride = useSiftStore((s) => s.setGeminiApiKeyOverride);
  const setGuideDismissed = useSiftStore((s) => s.setGuideDismissed);

  const [pairPhoneInput, setPairPhoneInput] = useState("");
  const [pairingLoading, setPairingLoading] = useState(false);
  const [pairError, setPairError] = useState<string | null>(null);
  const [localPairingCode, setLocalPairingCode] = useState<string | null>(null);
  const [codeCopied, setCodeCopied] = useState(false);
  const [isWaitingLink, setIsWaitingLink] = useState(false);

  const [urlInput, setUrlInput] = useState(backendUrl);
  const [apiKeyInput, setApiKeyInput] = useState(geminiApiKeyOverride);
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
    setApiKeyInput(geminiApiKeyOverride);
  }, [geminiApiKeyOverride]);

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
      const st = query.state.data?.status;
      if (isWaitingLink || st === "awaiting_pairing_code" || st === "connecting") {
        return 2500;
      }
      return 12000;
    }
  });

  const wa = whatsappQuery.data;
  const waStatus = wa?.status ?? "disconnected";

  useEffect(() => {
    if (waStatus === "connected") {
      setIsWaitingLink(false);
      setLocalPairingCode(null);
      setPairError(null);
      void healthQuery.refetch();
    }
  }, [waStatus]);

  const logoutMutation = useMutation({
    mutationFn: () => siftApi.logoutWhatsApp(backendUrl),
    onSuccess: () => {
      setLocalPairingCode(null);
      setPairError(null);
      setIsWaitingLink(false);
      void whatsappQuery.refetch();
      void healthQuery.refetch();
    }
  });

  const handleRequestPairingCode = async () => {
    const digits = pairPhoneInput.replace(/[^\d]/g, "");
    if (digits.length < 7) {
      setPairError("Enter your phone number with country code (e.g., +91 98765 43210).");
      return;
    }
    setPairError(null);
    setCodeCopied(false);
    setPairingLoading(true);
    try {
      const response = await siftApi.requestWhatsAppPairingCode(backendUrl, digits);
      setLocalPairingCode(response.pairingCode);
      setIsWaitingLink(true);
      void whatsappQuery.refetch();
    } catch (error) {
      setPairError(error instanceof Error ? error.message : "Could not generate pairing code.");
    } finally {
      setPairingLoading(false);
    }
  };

  const activePairingCode = waStatus === "connected" ? null : wa?.pairingCode ?? localPairingCode;

  const handleCopyCode = async () => {
    if (!activePairingCode) return;
    await Clipboard.setStringAsync(activePairingCode);
    setCodeCopied(true);
    setTimeout(() => setCodeCopied(false), 2000);
  };

  const handleSelectGeminiModel = async (model: GeminiModelId) => {
    setAiStatus(null);
    await saveModel(model);
    try {
      await siftApi.updateAISettings(backendUrl, { model });
      setAiStatus(`Gemini model switched to ${model}.`);
      void aiSettingsQuery.refetch();
      void healthQuery.refetch();
    } catch {
      setAiStatus(`Saved ${model} on device (backend unreachable).`);
    }
  };

  const handleSaveGeminiKey = async () => {
    setSavingAi(true);
    setAiStatus(null);
    try {
      const savedLocal = await saveApiKeyOverride(apiKeyInput);
      setApiKeyInput(savedLocal);
      const updated = await siftApi.updateAISettings(backendUrl, {
        api_key: savedLocal
      });
      setAiStatus(
        savedLocal
          ? `GEMINI_API_KEY override saved securely (${updated.api_key_source}).`
          : `Override cleared. Using ${updated.api_key_source === "env" ? "backend/.env key" : "no key"}.`
      );
      void aiSettingsQuery.refetch();
      void healthQuery.refetch();
    } catch (error) {
      setAiStatus(error instanceof Error ? error.message : "Could not save Gemini API key.");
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

  const handleUseAutoUrl = async () => {
    setSavingUrl(true);
    setTestResult(null);
    try {
      const autoUrl = await resetBackendUrlToAuto();
      setUrlInput(autoUrl);
      setTestResult({ ok: true, message: `Switched to auto-detected URL: ${autoUrl}` });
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
        message: `Connected (${health.model}) · ${health.item_count} total entries`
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

  const handleShowSetupGuide = async () => {
    await setGuideDismissed(false);
    navigation.navigate("ReportHome");
  };

  const confirmUnlink = () => {
    Alert.alert(
      "Unlink WhatsApp?",
      "This resets the saved Baileys session on the server so you can link again.",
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

  const waTone =
    waStatus === "connected"
      ? "active"
      : waStatus === "awaiting_pairing_code" || waStatus === "qr_ready" || waStatus === "connecting"
        ? "warning"
        : "error";

  const waLabel =
    waStatus === "connected"
      ? "Connected"
      : waStatus === "awaiting_pairing_code"
        ? "Waiting for Link"
        : waStatus === "connecting"
          ? "Connecting"
          : waStatus === "qr_ready"
            ? "Ready to Pair"
            : "Disconnected";

  const aiSnapshot = aiSettingsQuery.data;
  const activeModel = aiSnapshot?.model ?? geminiModel;
  const autoSource = getAutoDetectSource();
  const autoSourceLabel =
    autoSource === "env"
      ? "Windows startup script (mobile/.env)"
      : autoSource === "expo"
        ? "Expo Go dev host IP"
        : "Localhost fallback";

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
        <Text style={styles.sectionHeader}>LINK WITH PHONE NUMBER</Text>
        <Surface elevation={1} style={styles.cardPadded}>
          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <Text style={styles.rowTitle}>Personal WhatsApp</Text>
              <Text style={styles.monoHint}>
                {waStatus === "connected" && wa?.linkedPhone
                  ? `Linked to +${wa.linkedPhone}`
                  : whatsappQuery.isError
                    ? "Backend unreachable"
                    : "Link directly from this phone without a QR code"}
              </Text>
            </View>
            <StatusPill label={waLabel} tone={waTone} />
          </View>

          {waStatus !== "connected" ? (
            <>
              <TextInput
                mode="outlined"
                label="WhatsApp Phone Number (with country code)"
                value={pairPhoneInput}
                onChangeText={setPairPhoneInput}
                style={styles.paperInput}
                placeholder="+91 98765 43210"
                keyboardType="phone-pad"
                autoCorrect={false}
                outlineColor={colors.borderStrong}
                activeOutlineColor={colors.accent}
              />

              <View style={styles.singleButtonTop}>
                <PrimaryButton
                  label="Get Pairing Code"
                  onPress={() => void handleRequestPairingCode()}
                  loading={pairingLoading}
                  disabled={whatsappQuery.isError}
                />
              </View>

              {pairError ? <Text style={styles.errorText}>{pairError}</Text> : null}

              {activePairingCode ? (
                <View style={styles.pairingCodeCard}>
                  <Text style={styles.pairingEyebrow}>YOUR 8-CHARACTER PAIRING CODE</Text>
                  <Text selectable style={styles.pairingCodeValue}>
                    {activePairingCode}
                  </Text>
                  <View style={styles.copyCodeWrap}>
                    <PrimaryButton
                      label={codeCopied ? "Code Copied" : "Copy Code"}
                      icon={codeCopied ? "check" : "content-copy"}
                      onPress={() => void handleCopyCode()}
                      variant="secondary"
                    />
                  </View>
                  <Text style={styles.waitingHint}>
                    Checking connection automatically every 2.5 seconds...
                  </Text>
                </View>
              ) : null}

              <View style={styles.stepsBox}>
                <Text style={styles.stepsTitle}>How to link:</Text>
                <Text style={styles.stepLine}>
                  1. Open WhatsApp → Settings → Linked Devices → Link a Device
                </Text>
                <Text style={styles.stepLine}>
                  2. Tap "Link with phone number instead"
                </Text>
                <Text style={styles.stepLine}>
                  3. Enter the 8-character code shown above
                </Text>
              </View>
            </>
          ) : (
            <View style={styles.connectedNote}>
              <Text style={styles.connectedNoteText}>
                WhatsApp is linked. Go to Contacts → Import from WhatsApp to pick which chats to track.
              </Text>
            </View>
          )}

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
                label="Unlink"
                onPress={confirmUnlink}
                variant="danger"
                loading={logoutMutation.isPending}
                disabled={whatsappQuery.isError}
              />
            </View>
          </View>
        </Surface>

        <Text style={styles.sectionHeader}>SETUP GUIDE</Text>
        <Surface elevation={1} style={styles.cardPadded}>
          <Text style={styles.rowTitle}>Step-by-step checklist</Text>
          <Text style={styles.guideDesc}>
            {guideDismissed
              ? "Reopen the interactive checklist on the Report screen to verify backend, WhatsApp, contacts, and first slip."
              : "The setup checklist is currently visible on the Report screen."}
          </Text>
          <View style={styles.singleButtonTop}>
            <PrimaryButton
              label="Show Setup Guide on Home"
              icon="playlist-check"
              onPress={() => void handleShowSetupGuide()}
              variant="tonal"
            />
          </View>
        </Surface>

        <Text style={styles.sectionHeader}>GEMINI FREE API</Text>
        <Surface elevation={1} style={styles.cardPadded}>
          <View style={styles.rowBetween}>
            <Text style={styles.fieldLabel}>Gemini Model</Text>
            <StatusPill
              label={aiSnapshot?.has_api_key ? `Key: ${aiSnapshot.api_key_source}` : "No API Key"}
              tone={aiSnapshot?.has_api_key ? "active" : "warning"}
            />
          </View>

          <View style={styles.chipRow}>
            {GEMINI_MODEL_OPTIONS.map((model) => (
              <FilterChip
                key={model}
                label={model}
                selected={activeModel === model}
                onPress={() => void handleSelectGeminiModel(model)}
              />
            ))}
          </View>

          <Text style={styles.monoHint}>
            {`Active backend model: ${aiSnapshot?.model ?? healthQuery.data?.model ?? "unknown"}`}
          </Text>

          <TextInput
            mode="outlined"
            label="Optional GEMINI_API_KEY Override"
            value={apiKeyInput}
            onChangeText={setApiKeyInput}
            style={styles.paperInput}
            placeholder={
              aiSnapshot?.has_api_key ? "Paste key to override backend/.env" : "AIza..."
            }
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            outlineColor={colors.borderStrong}
            activeOutlineColor={colors.accent}
          />
          <View style={styles.buttonRow}>
            <View style={styles.flex}>
              <PrimaryButton
                label="Save Key Override"
                onPress={() => void handleSaveGeminiKey()}
                variant="secondary"
                loading={savingAi}
              />
            </View>
            {apiKeyInput.length > 0 || aiSnapshot?.api_key_source === "override" ? (
              <View style={styles.flex}>
                <PrimaryButton
                  label="Clear Override"
                  onPress={() => {
                    setApiKeyInput("");
                    void (async () => {
                      setSavingAi(true);
                      try {
                        await saveApiKeyOverride("");
                        await siftApi.updateAISettings(backendUrl, { api_key: "" });
                        setAiStatus("Override cleared. Using backend/.env key.");
                        void aiSettingsQuery.refetch();
                      } finally {
                        setSavingAi(false);
                      }
                    })();
                  }}
                  variant="danger"
                  disabled={savingAi}
                />
              </View>
            ) : null}
          </View>
          {aiStatus ? <Text style={styles.aiStatusText}>{aiStatus}</Text> : null}
        </Surface>

        <Text style={styles.sectionHeader}>DEVELOPER SETTINGS</Text>
        <Surface elevation={1} style={styles.cardPadded}>
          <TextInput
            mode="outlined"
            label="Local Backend Base URL"
            value={urlInput}
            onChangeText={setUrlInput}
            style={styles.paperInputNoTop}
            placeholder="http://localhost:3000"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            outlineColor={colors.borderStrong}
            activeOutlineColor={colors.accent}
          />
          <Text style={styles.monoHint}>
            {`Auto-detected (${autoSourceLabel}): ${detectedBackendUrl}`}
          </Text>
          <Text style={styles.monoHint}>
            {isManualBackendUrl
              ? "Currently using a manual override."
              : "Using automatic URL detection."}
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

          {isManualBackendUrl ? (
            <View style={styles.singleButtonTop}>
              <PrimaryButton
                label="Use Auto-Detected URL"
                icon="auto-fix"
                onPress={() => void handleUseAutoUrl()}
                variant="tonal"
                disabled={savingUrl}
              />
            </View>
          ) : null}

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
                  { color: testResult.ok ? colors.accentOnSoft : colors.danger }
                ]}
              >
                {testResult.message}
              </Text>
            </View>
          ) : null}
        </Surface>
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
    padding: spacing.md + 2,
    backgroundColor: colors.surface,
    borderRadius: radii.lg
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
  guideDesc: {
    ...typography.bodySmall,
    marginTop: spacing.xs
  },
  singleButtonTop: {
    marginTop: spacing.sm + 4
  },
  pairingCodeCard: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.accentSoft,
    alignItems: "center"
  },
  pairingEyebrow: {
    ...typography.label,
    fontSize: 11,
    letterSpacing: 0.7,
    color: colors.accentOnSoft
  },
  pairingCodeValue: {
    fontSize: 32,
    lineHeight: 40,
    fontWeight: "700",
    fontFamily: "monospace",
    letterSpacing: 4,
    color: colors.ink,
    marginTop: spacing.xs
  },
  copyCodeWrap: {
    marginTop: spacing.sm + 2,
    alignSelf: "stretch"
  },
  waitingHint: {
    ...typography.bodySmall,
    fontSize: 12,
    color: colors.accentOnSoft,
    marginTop: spacing.sm
  },
  stepsBox: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceLow,
    gap: 6
  },
  stepsTitle: {
    ...typography.label,
    color: colors.ink,
    marginBottom: 2
  },
  stepLine: {
    ...typography.bodySmall,
    fontSize: 13,
    lineHeight: 19,
    color: colors.inkSecondary
  },
  connectedNote: {
    marginTop: spacing.md,
    padding: spacing.sm + 4,
    borderRadius: radii.md,
    backgroundColor: colors.accentSoft
  },
  connectedNoteText: {
    ...typography.bodySmall,
    color: colors.accentOnSoft,
    fontWeight: "600"
  },
  errorText: {
    ...typography.bodySmall,
    color: colors.danger,
    marginTop: spacing.sm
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
  paperInput: {
    marginTop: spacing.md,
    backgroundColor: colors.surface
  },
  paperInputNoTop: {
    backgroundColor: colors.surface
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
