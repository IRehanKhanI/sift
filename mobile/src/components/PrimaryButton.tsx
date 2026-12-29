import React from "react";
import { StyleSheet } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Button } from "react-native-paper";
import { colors, radii, touchTargetMin } from "../theme/tokens";

interface PrimaryButtonProps {
  label: string;
  onPress: () => void;
  variant?: "primary" | "tonal" | "secondary" | "danger";
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
}

export function PrimaryButton({
  label,
  onPress,
  variant = "primary",
  icon,
  disabled = false,
  loading = false,
  accessibilityLabel
}: PrimaryButtonProps) {
  const mode =
    variant === "primary"
      ? "contained"
      : variant === "tonal"
        ? "contained-tonal"
        : "outlined";

  const buttonColor =
    variant === "primary"
      ? colors.accent
      : variant === "tonal"
        ? colors.accentSoft
        : variant === "danger"
          ? colors.dangerSoft
          : colors.surface;

  const textColor =
    variant === "primary"
      ? colors.onAccent
      : variant === "tonal"
        ? colors.accentOnSoft
        : variant === "danger"
          ? colors.danger
          : colors.ink;

  const borderStyle =
    variant === "danger"
      ? styles.dangerBorder
      : variant === "secondary"
        ? styles.secondaryBorder
        : undefined;

  return (
    <Button
      mode={mode}
      icon={icon}
      onPress={onPress}
      disabled={disabled || loading}
      loading={loading}
      buttonColor={buttonColor}
      textColor={textColor}
      accessibilityLabel={accessibilityLabel ?? label}
      contentStyle={styles.content}
      labelStyle={styles.label}
      style={[styles.button, borderStyle]}
    >
      {label}
    </Button>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: radii.pill,
    justifyContent: "center"
  },
  content: {
    minHeight: touchTargetMin
  },
  label: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
    letterSpacing: 0.1
  },
  secondaryBorder: {
    borderColor: colors.borderStrong,
    borderWidth: 1
  },
  dangerBorder: {
    borderColor: colors.dangerBorder,
    borderWidth: 1
  }
});
