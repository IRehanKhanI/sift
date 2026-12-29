import React from "react";
import { StyleSheet } from "react-native";
import { Chip } from "react-native-paper";
import { colors, radii } from "../theme/tokens";

interface FilterChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  tone?: "default" | "amber";
}

export function FilterChip({ label, selected, onPress, tone = "default" }: FilterChipProps) {
  const isAmber = tone === "amber";

  const backgroundColor = selected
    ? isAmber
      ? colors.amberSoft
      : colors.accentSoft
    : colors.surface;

  const borderColor = selected
    ? backgroundColor
    : isAmber
      ? colors.amberBorder
      : colors.borderStrong;

  const textColor = selected
    ? isAmber
      ? colors.amberOnSoft
      : colors.accentOnSoft
    : isAmber
      ? colors.amber
      : colors.ink;

  return (
    <Chip
      mode={selected ? "flat" : "outlined"}
      selected={selected}
      onPress={onPress}
      selectedColor={textColor}
      showSelectedCheck
      style={[styles.chip, { backgroundColor, borderColor }]}
      textStyle={[styles.label, { color: textColor }]}
    >
      {label}
    </Chip>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 40,
    borderRadius: radii.sm,
    justifyContent: "center"
  },
  label: {
    fontSize: 13,
    fontWeight: "600"
  }
});
