import React, { useMemo, useState } from "react";
import { FlatList, Image, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Surface, Text } from "react-native-paper";
import { siftApi } from "../api/client";
import { EmptyState } from "../components/EmptyState";
import { EntryEditorSheet } from "../components/EntryEditorSheet";
import { ErrorBanner } from "../components/ErrorBanner";
import { ImagePreviewModal } from "../components/ImagePreviewModal";
import { LoadingRows } from "../components/LoadingRows";
import { useSiftStore } from "../store/useSiftStore";
import { colors, radii, spacing, typography } from "../theme/tokens";
import type { IngestedItemWithMeta, SlipEntryRecord, SlipEntryWithItemMeta } from "../types";
import {
  formatCost,
  formatShortTimestamp,
  formatSlipDateLabel,
  getDateRangeBounds
} from "../utils/format";
import { resolveImageUrl } from "../utils/image";
import type { ReportStackParamList } from "./ReportScreen";

type Props = NativeStackScreenProps<ReportStackParamList, "CategoryItems">;

function toPreviewItem(entry: SlipEntryWithItemMeta): IngestedItemWithMeta {
  return {
    id: entry.item_id,
    contact_id: entry.contact_id,
    whatsapp_message_id: null,
    sender_phone: entry.sender_phone,
    correlation_group_id: null,
    item_type: entry.item_type,
    text_content: entry.text_content,
    image_path: null,
    image_hash: null,
    received_at: entry.received_at,
    processed_at: null,
    status: "done",
    contact_display_name: entry.contact_display_name,
    contact_whatsapp_name: entry.contact_display_name,
    image_url: entry.image_url,
    categories: entry.categories,
    raw_text: entry.raw_text,
    slip_ref: entry.slip_ref,
    slip_date: entry.slip_date,
    cost: entry.cost,
    needs_review: entry.needs_review,
    entry_count: 1,
    entries: [
      {
        id: entry.id,
        item_id: entry.item_id,
        category_id: entry.category_id,
        category_name: entry.category_name,
        slip_ref: entry.slip_ref,
        slip_date: entry.slip_date,
        raw_text: entry.raw_text,
        cost: entry.cost,
        needs_review: entry.needs_review,
        slip_printed_or_circled_total: entry.slip_printed_or_circled_total,
        created_at: entry.created_at
      }
    ]
  };
}

export function CategoryItemsScreen({ route }: Props) {
  const { categoryId } = route.params;
  const queryClient = useQueryClient();
  const backendUrl = useSiftStore((s) => s.backendUrl);
  const datePreset = useSiftStore((s) => s.datePreset);
  const selectedContactId = useSiftStore((s) => s.selectedContactId);
  const selectedSlipDate = useSiftStore((s) => s.selectedSlipDate);
  const needsReviewOnly = useSiftStore((s) => s.needsReviewOnly);
  const [previewItem, setPreviewItem] = useState<IngestedItemWithMeta | null>(null);
  const [editingEntry, setEditingEntry] = useState<SlipEntryRecord | null>(null);

  const bounds = useMemo(() => getDateRangeBounds(datePreset), [datePreset]);

  const query = useQuery({
    queryKey: [
      "category-items",
      backendUrl,
      categoryId,
      datePreset,
      selectedContactId,
      selectedSlipDate,
      needsReviewOnly
    ],
    queryFn: () =>
      siftApi.getCategoryItems(backendUrl, categoryId, {
        ...bounds,
        contact_id: selectedContactId,
        slip_date: selectedSlipDate,
        needs_review: needsReviewOnly
      }),
    staleTime: 0
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["report-counts"] });
    void queryClient.invalidateQueries({ queryKey: ["report-in-all"] });
    void queryClient.invalidateQueries({ queryKey: ["report-all-items"] });
    void queryClient.invalidateQueries({ queryKey: ["report-search"] });
    void queryClient.invalidateQueries({ queryKey: ["category-items"] });
    void queryClient.invalidateQueries({ queryKey: ["health"] });
  };

  const quickResolveMutation = useMutation({
    mutationFn: (entryId: number) =>
      siftApi.updateSlipEntry(backendUrl, entryId, { needs_review: false }),
    onSuccess: invalidateAll
  });

  const entries = query.data?.items ?? [];
  const totalCost = query.data?.total_cost ?? 0;
  const reviewCount = entries.filter((entry) => entry.needs_review).length;

  const renderItem = ({ item }: { item: SlipEntryWithItemMeta }) => {
    const remoteUrl = resolveImageUrl(backendUrl, item.image_url);

    return (
      <Surface elevation={1} style={styles.cardSurface}>
        <Pressable
          onPress={() => setPreviewItem(toPreviewItem(item))}
          android_ripple={{ color: "rgba(11, 93, 75, 0.08)" }}
          style={({ pressed }) => [styles.itemCard, pressed && styles.itemCardPressed]}
        >
          {remoteUrl ? (
            <Image source={{ uri: remoteUrl }} style={styles.thumbnail} resizeMode="cover" />
          ) : (
            <View style={styles.thumbnailPlaceholder}>
              <MaterialCommunityIcons name="text-box-outline" size={24} color={colors.slate} />
            </View>
          )}
          <View style={styles.itemBody}>
            <View style={styles.topLine}>
              <Text style={styles.rawText} numberOfLines={2}>
                {item.raw_text}
              </Text>
              <Text style={[styles.costValue, item.needs_review && styles.costValueReview]}>
                {formatCost(item.cost)}
              </Text>
            </View>

            <View style={styles.metaPills}>
              {item.slip_ref ? (
                <View style={styles.metaPill}>
                  <Text style={styles.metaPillText}>{`Slip #${item.slip_ref}`}</Text>
                </View>
              ) : null}
              {item.slip_date ? (
                <View style={styles.metaPill}>
                  <Text style={styles.metaPillText}>{formatSlipDateLabel(item.slip_date)}</Text>
                </View>
              ) : null}
              {item.needs_review ? (
                <View style={styles.reviewPill}>
                  <Text style={styles.reviewPillText}>Needs Review</Text>
                </View>
              ) : null}
            </View>

            {item.slip_printed_or_circled_total !== null ? (
              <Text style={styles.circledHint}>
                {`Circled slip total: ${formatCost(item.slip_printed_or_circled_total)}`}
              </Text>
            ) : null}

            <Text style={styles.timestamp}>
              {`${item.contact_display_name} · ${formatShortTimestamp(item.received_at)}`}
            </Text>

            <View style={styles.actionRow}>
              <Button
                mode="outlined"
                compact
                icon="pencil-outline"
                onPress={() => setEditingEntry(item)}
                textColor={colors.ink}
                style={styles.actionBtn}
                contentStyle={styles.actionBtnContent}
                labelStyle={styles.actionBtnLabel}
              >
                {item.needs_review ? "Fix Entry" : "Edit"}
              </Button>
              {item.needs_review ? (
                <Button
                  mode="contained-tonal"
                  compact
                  icon="check"
                  loading={
                    quickResolveMutation.isPending && quickResolveMutation.variables === item.id
                  }
                  disabled={quickResolveMutation.isPending}
                  onPress={() => quickResolveMutation.mutate(item.id)}
                  buttonColor={colors.accentSoft}
                  textColor={colors.accentOnSoft}
                  style={styles.resolveBtn}
                  contentStyle={styles.actionBtnContent}
                  labelStyle={styles.actionBtnLabel}
                >
                  Mark Resolved
                </Button>
              ) : null}
            </View>
          </View>
        </Pressable>
      </Surface>
    );
  };

  return (
    <View style={styles.container}>
      <Surface elevation={0} style={styles.summaryStrip}>
        <View style={styles.summaryCell}>
          <Text style={styles.summaryLabel}>ENTRIES</Text>
          <Text style={styles.summaryValue}>{entries.length}</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryCell}>
          <Text style={styles.summaryLabel}>TOTAL COST</Text>
          <Text style={[styles.summaryValue, styles.summaryCost]}>{formatCost(totalCost)}</Text>
        </View>
        {reviewCount > 0 ? (
          <>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryCell}>
              <Text style={styles.summaryLabel}>REVIEW</Text>
              <Text style={[styles.summaryValue, styles.summaryReview]}>{reviewCount}</Text>
            </View>
          </>
        ) : null}
      </Surface>

      {query.isError ? (
        <ErrorBanner
          title="Could not load entries"
          message="Verify the local backend is reachable and try again."
          onRetry={() => void query.refetch()}
        />
      ) : null}

      {query.isLoading ? (
        <View style={styles.loadingPad}>
          <LoadingRows count={4} />
        </View>
      ) : (
        <FlatList
          data={entries}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching}
              onRefresh={() => void query.refetch()}
              colors={[colors.accent]}
              tintColor={colors.accent}
            />
          }
          ListEmptyComponent={
            <EmptyState
              title="No entries in this category"
              message="Try clearing date, slip date, contact, or Needs Review filters on the Report screen."
            />
          }
        />
      )}

      <ImagePreviewModal
        item={previewItem}
        baseUrl={backendUrl}
        onClose={() => setPreviewItem(null)}
      />

      <EntryEditorSheet
        entry={editingEntry}
        onClose={() => setEditingEntry(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas
  },
  summaryStrip: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: spacing.md,
    marginTop: spacing.sm,
    backgroundColor: colors.accentSoft,
    borderRadius: radii.lg
  },
  summaryCell: {
    flex: 1,
    paddingVertical: spacing.md - 2,
    alignItems: "center"
  },
  summaryDivider: {
    width: StyleSheet.hairlineWidth,
    height: 30,
    backgroundColor: colors.accentBorder
  },
  summaryLabel: {
    ...typography.label,
    fontSize: 10,
    letterSpacing: 0.7,
    color: colors.accentOnSoft
  },
  summaryValue: {
    fontSize: 22,
    lineHeight: 26,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    color: colors.ink,
    marginTop: 2
  },
  summaryCost: {
    color: colors.accentOnSoft
  },
  summaryReview: {
    color: colors.amber
  },
  loadingPad: {
    marginTop: spacing.md
  },
  listContent: {
    paddingVertical: spacing.md,
    gap: spacing.sm + 2
  },
  cardSurface: {
    marginHorizontal: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    overflow: "hidden"
  },
  itemCard: {
    padding: spacing.md,
    flexDirection: "row",
    gap: spacing.md
  },
  itemCardPressed: {
    backgroundColor: colors.surfaceLow
  },
  thumbnail: {
    width: 72,
    height: 72,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceSubtle
  },
  thumbnailPlaceholder: {
    width: 72,
    height: 72,
    borderRadius: radii.sm,
    backgroundColor: colors.slateSoft,
    alignItems: "center",
    justifyContent: "center"
  },
  itemBody: {
    flex: 1
  },
  topLine: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.sm
  },
  rawText: {
    ...typography.mono,
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "700",
    color: colors.ink,
    flex: 1
  },
  costValue: {
    fontSize: 19,
    lineHeight: 23,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    color: colors.slate
  },
  costValueReview: {
    color: colors.amber
  },
  metaPills: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
    marginTop: spacing.xs + 2
  },
  metaPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.xs,
    backgroundColor: colors.surfaceLow
  },
  metaPillText: {
    ...typography.label,
    fontSize: 11,
    color: colors.inkSecondary
  },
  reviewPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.xs,
    backgroundColor: colors.amberSoft
  },
  reviewPillText: {
    ...typography.label,
    fontSize: 11,
    color: colors.amberOnSoft
  },
  circledHint: {
    ...typography.bodySmall,
    fontSize: 12,
    marginTop: 4
  },
  timestamp: {
    ...typography.mono,
    fontSize: 11,
    marginTop: spacing.xs + 2
  },
  actionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.sm + 2
  },
  actionBtn: {
    borderRadius: radii.pill,
    borderColor: colors.borderStrong
  },
  resolveBtn: {
    borderRadius: radii.pill
  },
  actionBtnContent: {
    minHeight: 38
  },
  actionBtnLabel: {
    fontSize: 12,
    fontWeight: "600",
    marginHorizontal: 10
  }
});
