import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radii, spacing, touchTargetMin, typography } from "../theme/tokens";

interface PrimaryButtonProps {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
}

export function PrimaryButton({
  label,
  onPress,
  variant = "primary",
  disabled = false,
  loading = false,
  accessibilityLabel
}: PrimaryButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      android_ripple={{
        color: variant === "primary" ? "rgba(255,255,255,0.18)" : "rgba(23,24,26,0.08)"
      }}
      style={({ pressed }) => [
        styles.base,
        variant === "primary" && styles.primary,
        variant === "secondary" && styles.secondary,
        variant === "danger" && styles.danger,
        pressed && !isDisabled && variant === "primary" && styles.primaryPressed,
        pressed && !isDisabled && variant === "secondary" && styles.secondaryPressed,
        pressed && !isDisabled && variant === "danger" && styles.dangerPressed,
        isDisabled && styles.disabled
      ]}
    >
      <Text
        style={[
          styles.label,
          variant === "primary" && styles.primaryLabel,
          variant === "secondary" && styles.secondaryLabel,
          variant === "danger" && styles.dangerLabel
        ]}
      >
        {loading ? "Working..." : label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: touchTargetMin,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    alignItems: "center",
    justifyContent: "center"
  },
  primary: {
    backgroundColor: colors.accent
  },
  primaryPressed: {
    backgroundColor: colors.accentPressed
  },
  secondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong
  },
  secondaryPressed: {
    backgroundColor: colors.surfacePressed
  },
  danger: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder
  },
  dangerPressed: {
    backgroundColor: "#F5D6D6"
  },
  disabled: {
    opacity: 0.45
  },
  label: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "600"
  },
  primaryLabel: {
    color: colors.onAccent
  },
  secondaryLabel: {
    color: colors.ink
  },
  dangerLabel: {
    color: colors.danger
  }
});
