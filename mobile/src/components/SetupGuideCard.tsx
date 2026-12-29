import React, { useState } from "react";
import { LayoutAnimation, Platform, StyleSheet, UIManager, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Button, Card, Divider, List, ProgressBar, Text } from "react-native-paper";
import { colors, radii, spacing, typography } from "../theme/tokens";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface SetupGuideCardProps {
  serverOnline: boolean;
  whatsappConnected: boolean;
  hasActiveContact: boolean;
  hasProcessedItem: boolean;
  backendUrl: string;
  onOpenSettings: () => void;
  onOpenContacts: () => void;
  onDismiss: () => void;
}

interface GuideStep {
  id: string;
  title: string;
  description: string;
  done: boolean;
  actionLabel?: string;
  onAction?: () => void;
}

export function SetupGuideCard({
  serverOnline,
  whatsappConnected,
  hasActiveContact,
  hasProcessedItem,
  backendUrl,
  onOpenSettings,
  onOpenContacts,
  onDismiss
}: SetupGuideCardProps) {
  const [expanded, setExpanded] = useState(true);

  const steps: GuideStep[] = [
    {
      id: "backend",
      title: "Connect to local backend",
      description: serverOnline
        ? `Connected to ${backendUrl}`
        : `Could not reach ${backendUrl}. Start the server or update URL.`,
      done: serverOnline,
      actionLabel: serverOnline ? undefined : "Configure URL",
      onAction: serverOnline ? undefined : onOpenSettings
    },
    {
      id: "whatsapp",
      title: "Link your WhatsApp account",
      description: whatsappConnected
        ? "Personal WhatsApp is linked and listening"
        : "Enter your phone number in Settings and paste the 8-character pairing code.",
      done: whatsappConnected,
      actionLabel: whatsappConnected ? undefined : "Link Now",
      onAction: whatsappConnected ? undefined : onOpenSettings
    },
    {
      id: "contact",
      title: "Pick a contact to track",
      description: hasActiveContact
        ? "At least one whitelisted contact is active"
        : "Import specific chats from WhatsApp or add a phone number manually.",
      done: hasActiveContact,
      actionLabel: hasActiveContact ? undefined : "Add Contact",
      onAction: hasActiveContact ? undefined : onOpenContacts
    },
    {
      id: "test",
      title: "Send a test slip or text",
      description: hasProcessedItem
        ? "First entry parsed and tallied in SQLite"
        : "Send a slip photo or a text like 510-30 from a tracked chat to see live counts.",
      done: hasProcessedItem
    }
  ];

  const completedCount = steps.filter((step) => step.done).length;
  const allDone = completedCount === steps.length;
  const progress = completedCount / steps.length;
  const nextStepIndex = steps.findIndex((step) => !step.done);

  const toggleExpanded = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded((prev) => !prev);
  };

  return (
    <Card mode="elevated" elevation={1} style={styles.card}>
      <Card.Content style={styles.content}>
        <View style={styles.headerRow}>
          <View style={styles.headerText}>
            <Text style={styles.eyebrow}>
              {allDone ? "SETUP COMPLETE" : `GETTING STARTED · ${completedCount} OF ${steps.length}`}
            </Text>
            <Text style={styles.title}>
              {allDone ? "All ready to tally slips" : "Finish setting up Sift"}
            </Text>
          </View>
          <Button
            mode="text"
            compact
            onPress={toggleExpanded}
            textColor={colors.accent}
            icon={expanded ? "chevron-up" : "chevron-down"}
            contentStyle={styles.compactBtnContent}
            accessibilityLabel={expanded ? "Collapse setup guide" : "Expand setup guide"}
          >
            {expanded ? "Hide" : "Show"}
          </Button>
        </View>

        <ProgressBar
          progress={progress}
          color={allDone ? colors.accent : colors.slate}
          style={styles.progressBar}
        />

        {expanded ? (
          <View style={styles.stepsWrap}>
            {steps.map((step, index) => {
              const isCurrent = !allDone && index === nextStepIndex;
              return (
                <View key={step.id}>
                  {index > 0 ? <Divider style={styles.divider} /> : null}
                  <List.Item
                    title={step.title}
                    titleNumberOfLines={2}
                    titleStyle={[
                      styles.stepTitle,
                      step.done && styles.stepTitleDone,
                      isCurrent && styles.stepTitleCurrent
                    ]}
                    description={step.description}
                    descriptionNumberOfLines={3}
                    descriptionStyle={styles.stepDescription}
                    style={[styles.stepItem, isCurrent && styles.stepItemCurrent]}
                    left={() => (
                      <View
                        style={[
                          styles.stepBadge,
                          step.done
                            ? styles.stepBadgeDone
                            : isCurrent
                              ? styles.stepBadgeCurrent
                              : styles.stepBadgePending
                        ]}
                      >
                        {step.done ? (
                          <MaterialCommunityIcons
                            name="check"
                            size={16}
                            color={colors.onAccent}
                          />
                        ) : (
                          <Text
                            style={[
                              styles.stepNumber,
                              isCurrent && styles.stepNumberCurrent
                            ]}
                          >
                            {index + 1}
                          </Text>
                        )}
                      </View>
                    )}
                    right={
                      step.actionLabel && step.onAction && isCurrent
                        ? () => (
                            <View style={styles.actionWrap}>
                              <Button
                                mode="contained-tonal"
                                compact
                                onPress={step.onAction}
                                contentStyle={styles.stepActionContent}
                                labelStyle={styles.stepActionLabel}
                              >
                                {step.actionLabel}
                              </Button>
                            </View>
                          )
                        : undefined
                    }
                    onPress={step.onAction}
                  />
                </View>
              );
            })}

            <View style={styles.footerRow}>
              <Text style={styles.footerHint}>
                {allDone
                  ? "Every step is verified. Reopen anytime in Settings."
                  : "Steps tick off automatically. Reopen anytime in Settings."}
              </Text>
              <Button
                mode={allDone ? "contained-tonal" : "text"}
                compact
                onPress={onDismiss}
                textColor={allDone ? colors.accentOnSoft : colors.inkSecondary}
                contentStyle={styles.compactBtnContent}
              >
                {allDone ? "Done" : "Dismiss"}
              </Button>
            </View>
          </View>
        ) : null}
      </Card.Content>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.surface
  },
  content: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm
  },
  headerText: {
    flex: 1
  },
  eyebrow: {
    ...typography.sectionTitle,
    fontSize: 11,
    color: colors.accent
  },
  title: {
    ...typography.rowTitle,
    fontSize: 17,
    marginTop: 2
  },
  compactBtnContent: {
    minHeight: 40,
    flexDirection: "row-reverse"
  },
  progressBar: {
    height: 6,
    borderRadius: radii.pill,
    marginTop: spacing.sm + 2,
    backgroundColor: colors.surfaceLow
  },
  stepsWrap: {
    marginTop: spacing.sm + 2
  },
  divider: {
    backgroundColor: colors.border
  },
  stepItem: {
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.xs,
    borderRadius: radii.md
  },
  stepItemCurrent: {
    backgroundColor: colors.accentSoft
  },
  stepTitle: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
    color: colors.ink
  },
  stepTitleDone: {
    color: colors.inkSecondary
  },
  stepTitleCurrent: {
    color: colors.accentOnSoft,
    fontWeight: "700"
  },
  stepDescription: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.inkSecondary,
    marginTop: 1
  },
  stepBadge: {
    width: 28,
    height: 28,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginLeft: 4
  },
  stepBadgeDone: {
    backgroundColor: colors.accent
  },
  stepBadgeCurrent: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.accent
  },
  stepBadgePending: {
    backgroundColor: colors.surfaceLow
  },
  stepNumber: {
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    color: colors.inkSecondary
  },
  stepNumberCurrent: {
    color: colors.accentOnSoft
  },
  actionWrap: {
    justifyContent: "center",
    paddingLeft: spacing.xs
  },
  stepActionContent: {
    minHeight: 38,
    paddingHorizontal: 4
  },
  stepActionLabel: {
    fontSize: 12,
    fontWeight: "700",
    marginHorizontal: 8
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginTop: spacing.xs + 2
  },
  footerHint: {
    ...typography.bodySmall,
    fontSize: 11,
    flex: 1,
    color: colors.inkTertiary
  }
});
