import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors, radii, spacing, typography } from "../theme/tokens";

export type PillTone = "active" | "warning" | "error" | "neutral";

interface StatusPillProps {
  label: string;
  tone: PillTone;
}

const toneStyles: Record<PillTone, { bg: string; border: string; text: string; dot: string }> = {
  active: {
    bg: colors.accentSoft,
    border: colors.accentBorder,
    text: colors.accent,
    dot: colors.accent
  },
  warning: {
    bg: colors.amberSoft,
    border: colors.amberBorder,
    text: colors.amber,
    dot: colors.amber
  },
  error: {
    bg: colors.dangerSoft,
    border: colors.dangerBorder,
    text: colors.danger,
    dot: colors.danger
  },
  neutral: {
    bg: colors.surfaceSubtle,
    border: colors.border,
    text: colors.inkSecondary,
    dot: colors.inkTertiary
  }
};

export function StatusPill({ label, tone }: StatusPillProps) {
  const palette = toneStyles[tone];
  return (
    <View style={[styles.container, { backgroundColor: palette.bg, borderColor: palette.border }]}>
      <View style={[styles.dot, { backgroundColor: palette.dot }]} />
      <Text style={[styles.text, { color: palette.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    borderWidth: 1,
    gap: 6
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: radii.pill
  },
  text: {
    ...typography.label
  }
});
