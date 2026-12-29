import React from "react";
import { Image, Modal, ScrollView, StyleSheet, View } from "react-native";
import { Chip, Divider, IconButton, Surface, Text } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radii, spacing, typography } from "../theme/tokens";
import type { IngestedItemWithMeta } from "../types";
import {
  formatCost,
  formatItemTypeLabel,
  formatShortTimestamp,
  formatSlipDateLabel
} from "../utils/format";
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

  const resolvedUrl = resolveImageUrl(baseUrl, item.image_url);
  const imageSource = resolvedUrl ? { uri: resolvedUrl } : null;

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
        <Surface elevation={0} style={styles.header}>
          <View style={styles.headerMeta}>
            <Text style={styles.sender} numberOfLines={1}>
              {item.contact_display_name}
            </Text>
            <Text style={styles.timestamp}>
              {formatItemTypeLabel(item.item_type)} · {formatShortTimestamp(item.received_at)}
            </Text>
          </View>
          <IconButton
            icon="close"
            size={22}
            iconColor={colors.ink}
            containerColor={colors.surfaceLow}
            onPress={onClose}
            accessibilityLabel="Close preview"
          />
        </Surface>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          {imageSource ? (
            <Surface elevation={1} style={styles.imageFrame}>
              <Image source={imageSource} style={styles.image} resizeMode="contain" />
            </Surface>
          ) : null}

          <Surface elevation={1} style={styles.detailCard}>
            <View style={styles.metaStrip}>
              {item.slip_ref ? (
                <Chip compact style={styles.metaChip} textStyle={styles.metaChipText}>
                  {`Slip #${item.slip_ref}`}
                </Chip>
              ) : null}
              {item.slip_date ? (
                <Chip compact style={styles.metaChip} textStyle={styles.metaChipText}>
                  {formatSlipDateLabel(item.slip_date)}
                </Chip>
              ) : null}
              {item.needs_review ? (
                <Chip compact style={styles.reviewChip} textStyle={styles.reviewChipText}>
                  Needs Review
                </Chip>
              ) : null}
            </View>

            {item.text_content ? (
              <>
                <Text style={styles.detailLabel}>CAPTION / MESSAGE</Text>
                <Text style={styles.detailBody}>{item.text_content}</Text>
              </>
            ) : null}

            <View style={styles.totalRow}>
              <Text style={styles.detailLabel}>
                {`EXTRACTED ENTRIES (${item.entries.length})`}
              </Text>
              <Text style={styles.totalAmount}>{`Total ${formatCost(item.cost)}`}</Text>
            </View>

            {item.entries.length === 0 ? (
              <Text style={styles.emptyText}>No handwritten entries extracted.</Text>
            ) : (
              <View style={styles.entriesTable}>
                {item.entries.map((entry, idx) => (
                  <View key={entry.id}>
                    {idx > 0 ? <Divider style={styles.divider} /> : null}
                    <View style={styles.entryRow}>
                      <View style={styles.entryLeft}>
                        <Text style={styles.entryRaw}>{entry.raw_text}</Text>
                        <Text style={styles.entryMeta}>
                          {entry.category_name}
                          {entry.slip_ref ? ` · #${entry.slip_ref}` : ""}
                          {entry.slip_date ? ` · ${formatSlipDateLabel(entry.slip_date)}` : ""}
                          {entry.needs_review ? " · Review" : ""}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.entryCost,
                          entry.needs_review && styles.entryCostReview
                        ]}
                      >
                        {formatCost(entry.cost)}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </Surface>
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
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    paddingVertical: spacing.xs + 2,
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
  scrollContent: {
    padding: spacing.md,
    gap: spacing.md
  },
  imageFrame: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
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
    borderRadius: radii.lg,
    padding: spacing.md
  },
  metaStrip: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs + 2,
    marginBottom: spacing.sm
  },
  metaChip: {
    backgroundColor: colors.surfaceLow
  },
  metaChipText: {
    ...typography.label,
    fontSize: 11,
    color: colors.ink
  },
  reviewChip: {
    backgroundColor: colors.amberSoft
  },
  reviewChipText: {
    ...typography.label,
    fontSize: 11,
    color: colors.amberOnSoft
  },
  detailLabel: {
    ...typography.sectionTitle,
    fontSize: 11,
    letterSpacing: 0.7
  },
  detailBody: {
    ...typography.body,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
    lineHeight: 22
  },
  totalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: spacing.xs,
    marginBottom: spacing.sm
  },
  totalAmount: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    color: colors.accent
  },
  emptyText: {
    ...typography.bodySmall
  },
  entriesTable: {
    borderRadius: radii.md,
    backgroundColor: colors.canvas,
    overflow: "hidden"
  },
  divider: {
    backgroundColor: colors.border
  },
  entryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.sm + 2
  },
  entryLeft: {
    flex: 1,
    paddingRight: spacing.sm
  },
  entryRaw: {
    ...typography.mono,
    fontSize: 14,
    fontWeight: "600",
    color: colors.ink
  },
  entryMeta: {
    ...typography.bodySmall,
    fontSize: 12,
    marginTop: 2
  },
  entryCost: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    color: colors.slate
  },
  entryCostReview: {
    color: colors.amber
  }
});
