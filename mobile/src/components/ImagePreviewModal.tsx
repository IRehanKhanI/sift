import React from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { colors, radii, spacing, touchTargetMin, typography } from "../theme/tokens";
import type { IngestedItemWithMeta } from "../types";
import { formatItemTypeLabel, formatShortTimestamp } from "../utils/format";
import { resolveImageUrl } from "../utils/image";

interface ImagePreviewModalProps {
  item: IngestedItemWithMeta | null;
  baseUrl: string;
  onClose: () => void;
}

export function ImagePreviewModal({ item, baseUrl, onClose }: ImagePreviewModalProps) {
  if (!item) {
    return null;
  }

  const imageSource = item.local_image
    ? item.local_image
    : resolveImageUrl(baseUrl, item.image_url)
      ? { uri: resolveImageUrl(baseUrl, item.image_url) as string }
      : null;

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
        <View style={styles.header}>
          <View style={styles.headerMeta}>
            <Text style={styles.sender} numberOfLines={1}>
              {item.contact_display_name}
            </Text>
            <Text style={styles.timestamp}>
              {formatItemTypeLabel(item.item_type)} · {formatShortTimestamp(item.received_at)}
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close preview"
            style={({ pressed }) => [styles.closeBtn, pressed && styles.closeBtnPressed]}
          >
            <MaterialCommunityIcons name="close" size={22} color={colors.ink} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          {imageSource ? (
            <View style={styles.imageFrame}>
              <Image source={imageSource} style={styles.image} resizeMode="contain" />
            </View>
          ) : null}

          <View style={styles.detailCard}>
            <Text style={styles.detailLabel}>CAPTURED MESSAGE</Text>
            <Text style={styles.detailBody}>
              {item.text_content ?? "Handwritten note image attached with no caption."}
            </Text>

            <Text style={[styles.detailLabel, styles.categoriesSpacing]}>ASSIGNED CATEGORIES</Text>
            <View style={styles.chipsWrap}>
              {item.categories.map((cat) => (
                <View key={cat} style={styles.chip}>
                  <Text style={styles.chipText}>{cat}</Text>
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface
  },
  headerMeta: {
    flex: 1,
    paddingRight: spacing.sm
  },
  sender: {
    ...typography.rowTitle,
    fontSize: 17
  },
  timestamp: {
    ...typography.mono,
    fontSize: 11,
    marginTop: 2
  },
  closeBtn: {
    width: touchTargetMin,
    height: touchTargetMin,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceSubtle,
    alignItems: "center",
    justifyContent: "center"
  },
  closeBtnPressed: {
    backgroundColor: colors.surfacePressed
  },
  scrollContent: {
    padding: spacing.md,
    gap: spacing.md
  },
  imageFrame: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xs,
    overflow: "hidden"
  },
  image: {
    width: "100%",
    height: 360,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceSubtle
  },
  detailCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md
  },
  detailLabel: {
    ...typography.sectionTitle,
    fontSize: 11,
    letterSpacing: 0.7
  },
  detailBody: {
    ...typography.body,
    marginTop: spacing.xs + 2,
    lineHeight: 23
  },
  categoriesSpacing: {
    marginTop: spacing.md
  },
  chipsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs + 2,
    marginTop: spacing.xs + 4
  },
  chip: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder
  },
  chipText: {
    ...typography.label,
    color: colors.accent
  }
});
