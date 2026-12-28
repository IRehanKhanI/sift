import React from "react";
import { StyleSheet, View } from "react-native";
import { colors, radii, spacing } from "../theme/tokens";

interface LoadingRowsProps {
  count?: number;
}

export function LoadingRows({ count = 4 }: LoadingRowsProps) {
  return (
    <View style={styles.container}>
      {Array.from({ length: count }).map((_, index) => (
        <View key={index} style={[styles.row, index === count - 1 && styles.lastRow]}>
          <View style={styles.leftBar} />
          <View style={styles.rightBar} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden"
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md + 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border
  },
  lastRow: {
    borderBottomWidth: 0
  },
  leftBar: {
    height: 16,
    width: "54%",
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceSubtle
  },
  rightBar: {
    height: 22,
    width: 36,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceSubtle
  }
});
