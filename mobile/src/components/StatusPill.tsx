import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors, radii, spacing, typography } from "../theme/tokens";

export type PillTone = "active" | "warning" | "error" | "neutral" | "inverted";

interface StatusPillProps {
  label: string;
  tone: PillTone;
}

const toneStyles: Record<PillTone, { bg: string; text: string; dot: string }> = {
  active: {
    bg: colors.accentSoft,
    text: colors.accentOnSoft,
    dot: colors.accent
  },
  warning: {
    bg: colors.amberSoft,
    text: colors.amberOnSoft,
    dot: colors.amber
  },
  error: {
    bg: colors.dangerSoft,
    text: colors.danger,
    dot: colors.danger
  },
  neutral: {
    bg: colors.surfaceLow,
    text: colors.inkSecondary,
    dot: colors.inkTertiary
  },
  inverted: {
    bg: "rgba(255, 255, 255, 0.16)",
    text: colors.onAccent,
    dot: "#9AE6C7"
  }
};

export function StatusPill({ label, tone }: StatusPillProps) {
  const palette = toneStyles[tone];
  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <View style={[styles.dot, { backgroundColor: palette.dot }]} />
      <Text style={[styles.text, { color: palette.text }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: radii.pill,
    gap: 6
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: radii.pill
  },
  text: {
    ...typography.label,
    fontSize: 12
  }
});
