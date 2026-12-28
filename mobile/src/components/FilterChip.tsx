import React from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { colors, radii, spacing, touchTargetMin, typography } from "../theme/tokens";

interface FilterChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
}

export function FilterChip({ label, selected, onPress }: FilterChipProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      android_ripple={{ color: "rgba(15, 92, 77, 0.14)" }}
      style={({ pressed }) => [
        styles.chip,
        selected && styles.chipSelected,
        pressed && !selected && styles.chipPressed
      ]}
    >
      <Text style={[styles.label, selected && styles.labelSelected]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: touchTargetMin - 8,
    paddingHorizontal: spacing.md - 2,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center"
  },
  chipSelected: {
    backgroundColor: colors.accent,
    borderColor: colors.accent
  },
  chipPressed: {
    backgroundColor: colors.surfacePressed
  },
  label: {
    ...typography.label,
    fontSize: 13,
    color: colors.ink
  },
  labelSelected: {
    color: colors.onAccent
  }
});
