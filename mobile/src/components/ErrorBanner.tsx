import React from "react";
import { StyleSheet, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Button, Surface, Text } from "react-native-paper";
import { colors, radii, spacing, typography } from "../theme/tokens";

interface ErrorBannerProps {
  title: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorBanner({ title, message, onRetry }: ErrorBannerProps) {
  return (
    <Surface elevation={0} style={styles.container} accessibilityRole="alert">
      <MaterialCommunityIcons name="alert-circle-outline" size={20} color={colors.danger} />
      <View style={styles.body}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.message}>{message}</Text>
      </View>
      {onRetry ? (
        <Button
          mode="outlined"
          compact
          onPress={onRetry}
          textColor={colors.danger}
          style={styles.retryButton}
          contentStyle={styles.retryContent}
          accessibilityLabel="Retry request"
        >
          Retry
        </Button>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: spacing.md,
    marginTop: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.dangerSoft,
    borderRadius: radii.lg,
    gap: spacing.sm
  },
  body: {
    flex: 1
  },
  title: {
    ...typography.label,
    fontSize: 13,
    color: colors.danger
  },
  message: {
    ...typography.bodySmall,
    color: colors.danger,
    marginTop: 2
  },
  retryButton: {
    borderRadius: radii.pill,
    borderColor: colors.dangerBorder,
    backgroundColor: colors.surface
  },
  retryContent: {
    minHeight: 40
  }
});
