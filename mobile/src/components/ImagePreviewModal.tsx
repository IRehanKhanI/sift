import React, { useEffect, useState } from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button, Chip, Divider, IconButton, Surface, Text } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { siftApi } from "../api/client";
import { colors, radii, spacing, typography } from "../theme/tokens";
import type { IngestedItemWithMeta, SlipEntryRecord } from "../types";
import {
  formatCost,
  formatItemTypeLabel,
  formatShortTimestamp,
  formatSlipDateLabel
} from "../utils/format";
import { resolveImageUrl } from "../utils/image";
import { EntryEditorForm } from "./EntryEditorSheet";

interface ImagePreviewModalProps {
  item: IngestedItemWithMeta | null;
  baseUrl: string;
  onClose: () => void;
}

export function ImagePreviewModal({ item, baseUrl, onClose }: ImagePreviewModalProps) {
  const queryClient = useQueryClient();
  const [localEntries, setLocalEntries] = useState<SlipEntryRecord[]>([]);
  const [editingEntry, setEditingEntry] = useState<SlipEntryRecord | null>(null);

  useEffect(() => {
    setLocalEntries(item?.entries ?? []);
    setEditingEntry(null);
  }, [item]);

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["report-counts"] });
    void queryClient.invalidateQueries({ queryKey: ["report-in-all"] });
    void queryClient.invalidateQueries({ queryKey: ["report-all-items"] });
    void queryClient.invalidateQueries({ queryKey: ["report-search"] });
    void queryClient.invalidateQueries({ queryKey: ["category-items"] });
    void queryClient.invalidateQueries({ queryKey: ["health"] });
  };

  const resolveAllMutation = useMutation({
    mutationFn: (itemId: number) => siftApi.resolveItemEntries(baseUrl, itemId),
    onSuccess: () => {
      setLocalEntries((prev) => prev.map((entry) => ({ ...entry, needs_review: false })));
      invalidateAll();
    }
  });

  if (!item) {
    return null;
  }

  const resolvedUrl = resolveImageUrl(baseUrl, item.image_url);
  const imageSource = resolvedUrl ? { uri: resolvedUrl } : null;
  const flaggedCount = localEntries.filter((entry) => entry.needs_review).length;
  const totalCost = localEntries.reduce((sum, entry) => sum + entry.cost, 0);

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
        <Surface elevation={0} style={styles.header}>
          <View style={styles.headerMeta}>
            <Text style={styles.sender} numberOfLines={1}>
              {editingEntry ? "Fix & Resolve Entry" : item.contact_display_name}
            </Text>
            <Text style={styles.timestamp}>
              {editingEntry
                ? "Compare against the slip photo above"
                : `${formatItemTypeLabel(item.item_type)} · ${formatShortTimestamp(item.received_at)}`}
            </Text>
          </View>
          <IconButton
            icon={editingEntry ? "arrow-left" : "close"}
            size={22}
            iconColor={colors.ink}
            containerColor={colors.surfaceLow}
            onPress={() => {
              if (editingEntry) {
                setEditingEntry(null);
              } else {
                onClose();
              }
            }}
            accessibilityLabel={editingEntry ? "Back to entries" : "Close preview"}
          />
        </Surface>

        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          {imageSource ? (
            <Surface elevation={1} style={styles.imageFrame}>
              <Image
                source={imageSource}
                style={editingEntry ? styles.imageCompact : styles.image}
                resizeMode="contain"
              />
            </Surface>
          ) : null}

          {editingEntry ? (
            <Surface elevation={1} style={styles.detailCard}>
              <EntryEditorForm
                entry={editingEntry}
                baseUrl={baseUrl}
                onSaved={(updated) => {
                  setLocalEntries((prev) =>
                    prev.map((row) => (row.id === updated.id ? updated : row))
                  );
                  setEditingEntry(null);
                }}
                onCancel={() => setEditingEntry(null)}
              />
            </Surface>
          ) : (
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
                {flaggedCount > 0 ? (
                  <Chip compact style={styles.reviewChip} textStyle={styles.reviewChipText}>
                    {`${flaggedCount} Needs Review`}
                  </Chip>
                ) : (
                  <Chip compact style={styles.resolvedChip} textStyle={styles.resolvedChipText}>
                    All Verified
                  </Chip>
                )}
              </View>

              {item.text_content ? (
                <>
                  <Text style={styles.detailLabel}>CAPTION / MESSAGE</Text>
                  <Text style={styles.detailBody}>{item.text_content}</Text>
                </>
              ) : null}

              <View style={styles.totalRow}>
                <Text style={styles.detailLabel}>
                  {`EXTRACTED ENTRIES (${localEntries.length})`}
                </Text>
                <Text style={styles.totalAmount}>{`Total ${formatCost(totalCost)}`}</Text>
              </View>

              {flaggedCount > 0 ? (
                <View style={styles.resolveAllRow}>
                  <Text style={styles.resolveHint}>Tap any entry to edit cost or category</Text>
                  <Button
                    mode="contained-tonal"
                    compact
                    icon="check-all"
                    loading={resolveAllMutation.isPending}
                    disabled={resolveAllMutation.isPending}
                    onPress={() => resolveAllMutation.mutate(item.id)}
                    buttonColor={colors.accentSoft}
                    textColor={colors.accentOnSoft}
                    contentStyle={styles.resolveAllContent}
                    labelStyle={styles.resolveAllLabel}
                  >
                    {`Resolve All (${flaggedCount})`}
                  </Button>
                </View>
              ) : (
                <Text style={styles.tapHint}>Tap any entry to edit cost, category, or re-flag.</Text>
              )}

              {localEntries.length === 0 ? (
                <Text style={styles.emptyText}>No handwritten entries extracted.</Text>
              ) : (
                <View style={styles.entriesTable}>
                  {localEntries.map((entry, idx) => (
                    <View key={entry.id}>
                      {idx > 0 ? <Divider style={styles.divider} /> : null}
                      <Pressable
                        onPress={() => setEditingEntry(entry)}
                        android_ripple={{ color: "rgba(11, 93, 75, 0.08)" }}
                        accessibilityRole="button"
                        accessibilityLabel={`Edit ${entry.raw_text}, cost ${formatCost(entry.cost)}`}
                        style={({ pressed }) => [
                          styles.entryRow,
                          entry.needs_review && styles.entryRowReview,
                          pressed && styles.entryRowPressed
                        ]}
                      >
                        <View style={styles.entryLeft}>
                          <Text style={styles.entryRaw}>{entry.raw_text}</Text>
                          <Text style={styles.entryMeta}>
                            {entry.category_name}
                            {entry.slip_ref ? ` · #${entry.slip_ref}` : ""}
                            {entry.slip_date ? ` · ${formatSlipDateLabel(entry.slip_date)}` : ""}
                            {entry.needs_review ? " · Review" : ""}
                          </Text>
                        </View>
                        <View style={styles.entryRight}>
                          <Text
                            style={[
                              styles.entryCost,
                              entry.needs_review && styles.entryCostReview
                            ]}
                          >
                            {formatCost(entry.cost)}
                          </Text>
                          <MaterialCommunityIcons
                            name={entry.needs_review ? "pencil-outline" : "check-circle-outline"}
                            size={18}
                            color={entry.needs_review ? colors.amber : colors.accent}
                          />
                        </View>
                      </Pressable>
                    </View>
                  ))}
                </View>
              )}
            </Surface>
          )}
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
    gap: spacing.md,
    paddingBottom: spacing.xl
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
  imageCompact: {
    width: "100%",
    height: 220,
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
  resolvedChip: {
    backgroundColor: colors.accentSoft
  },
  resolvedChipText: {
    ...typography.label,
    fontSize: 11,
    color: colors.accentOnSoft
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
    marginBottom: spacing.xs + 2
  },
  totalAmount: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    color: colors.accent
  },
  resolveAllRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginBottom: spacing.sm
  },
  resolveHint: {
    ...typography.bodySmall,
    fontSize: 12,
    flex: 1,
    color: colors.inkSecondary
  },
  tapHint: {
    ...typography.bodySmall,
    fontSize: 12,
    color: colors.inkTertiary,
    marginBottom: spacing.sm
  },
  resolveAllContent: {
    minHeight: 38
  },
  resolveAllLabel: {
    fontSize: 12,
    fontWeight: "700"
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
    paddingVertical: spacing.sm + 4,
    minHeight: 56
  },
  entryRowReview: {
    backgroundColor: "#FDF7EC"
  },
  entryRowPressed: {
    backgroundColor: colors.surfaceLow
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
  entryRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8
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
