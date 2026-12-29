import React from "react";
import { StyleSheet, View } from "react-native";
import { Divider, Surface } from "react-native-paper";
import { colors, radii, spacing } from "../theme/tokens";

interface LoadingRowsProps {
  count?: number;
}

export function LoadingRows({ count = 4 }: LoadingRowsProps) {
  return (
    <Surface elevation={0} style={styles.container}>
      {Array.from({ length: count }).map((_, index) => (
        <View key={index}>
          {index > 0 ? <Divider style={styles.divider} /> : null}
          <View style={styles.row}>
            <View style={styles.leftBar} />
            <View style={styles.rightBar} />
          </View>
        </View>
      ))}
    </Surface>
  );
}

const styles = StyleSheet.create({
  container: {
    marginHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    overflow: "hidden"
  },
  divider: {
    backgroundColor: colors.border
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md + 4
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
