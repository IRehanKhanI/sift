import React, { useMemo, useState } from "react";
import { FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { siftApi } from "../api/client";
import { EmptyState } from "../components/EmptyState";
import { ErrorBanner } from "../components/ErrorBanner";
import { ImagePreviewModal } from "../components/ImagePreviewModal";
import { LoadingRows } from "../components/LoadingRows";
import { getDemoCategoryItems } from "../data/staticDemoData";
import { useSiftStore } from "../store/useSiftStore";
import { colors, radii, spacing, typography } from "../theme/tokens";
import type { IngestedItemWithMeta } from "../types";
import { formatItemTypeLabel, formatShortTimestamp, getDateRangeBounds } from "../utils/format";
import { resolveImageUrl } from "../utils/image";
import type { ReportStackParamList } from "./ReportScreen";

type Props = NativeStackScreenProps<ReportStackParamList, "CategoryItems">;

export function CategoryItemsScreen({ route }: Props) {
  const { categoryId } = route.params;
  const backendUrl = useSiftStore((s) => s.backendUrl);
  const staticMode = useSiftStore((s) => s.staticMode);
  const datePreset = useSiftStore((s) => s.datePreset);
  const selectedContactId = useSiftStore((s) => s.selectedContactId);
  const [previewItem, setPreviewItem] = useState<IngestedItemWithMeta | null>(null);

  const bounds = useMemo(() => getDateRangeBounds(datePreset), [datePreset]);

  const query = useQuery({
    queryKey: ["category-items", backendUrl, categoryId, datePreset, selectedContactId],
    queryFn: () =>
      siftApi.getCategoryItems(backendUrl, categoryId, {
        ...bounds,
        contact_id: selectedContactId
      }),
    enabled: !staticMode
  });

  const demoItems = useMemo(
    () => (staticMode ? getDemoCategoryItems(categoryId, datePreset, selectedContactId) : []),
    [staticMode, categoryId, datePreset, selectedContactId]
  );

  const items = staticMode ? demoItems : query.data?.items ?? [];

  const renderItem = ({ item }: { item: IngestedItemWithMeta }) => {
    const remoteUrl = resolveImageUrl(backendUrl, item.image_url);
    const thumbSource = item.local_image
      ? item.local_image
      : remoteUrl
        ? { uri: remoteUrl }
        : null;

    return (
      <Pressable
        onPress={() => setPreviewItem(item)}
        android_ripple={{ color: "rgba(23, 24, 26, 0.06)" }}
        style={({ pressed }) => [styles.itemCard, pressed && styles.itemCardPressed]}
      >
        {thumbSource ? (
          <Image source={thumbSource} style={styles.thumbnail} resizeMode="cover" />
        ) : (
          <View style={styles.thumbnailPlaceholder}>
            <MaterialCommunityIcons name="text-box-outline" size={24} color={colors.inkTertiary} />
          </View>
        )}
        <View style={styles.itemBody}>
          <View style={styles.metaRow}>
            <Text style={styles.sender}>{item.contact_display_name}</Text>
            <Text style={styles.typeTag}>{formatItemTypeLabel(item.item_type)}</Text>
          </View>
          <Text style={styles.textContent} numberOfLines={3}>
            {item.text_content ?? "Handwritten note attached with no text caption."}
          </Text>
          <Text style={styles.timestamp}>{formatShortTimestamp(item.received_at)}</Text>
          {item.categories.length > 1 ? (
            <View style={styles.tagsWrap}>
              {item.categories.map((cat) => (
                <View key={cat} style={styles.catChip}>
                  <Text style={styles.catChipText}>{cat}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      {!staticMode && query.isError ? (
        <ErrorBanner
          title="Could not load category items"
          message="Verify the local backend is reachable and try again."
          onRetry={() => void query.refetch()}
        />
      ) : null}

      {!staticMode && query.isLoading ? (
        <View style={styles.loadingPad}>
          <LoadingRows count={4} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={!staticMode && query.isRefetching}
              onRefresh={() => {
                if (!staticMode) void query.refetch();
              }}
              colors={[colors.accent]}
              tintColor={colors.accent}
            />
          }
          ListEmptyComponent={
            <EmptyState
              title="No items in this category"
              message="Try switching the date or contact filter on the Report screen."
            />
          }
        />
      )}

      <ImagePreviewModal
        item={previewItem}
        baseUrl={backendUrl}
        onClose={() => setPreviewItem(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas
  },
  loadingPad: {
    marginTop: spacing.md
  },
  listContent: {
    paddingVertical: spacing.md,
    gap: spacing.sm + 2
  },
  itemCard: {
    marginHorizontal: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    gap: spacing.md
  },
  itemCardPressed: {
    backgroundColor: colors.surfacePressed
  },
  thumbnail: {
    width: 78,
    height: 78,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceSubtle,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border
  },
  thumbnailPlaceholder: {
    width: 78,
    height: 78,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceSubtle,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center"
  },
  itemBody: {
    flex: 1
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm
  },
  sender: {
    ...typography.rowTitle,
    fontSize: 15,
    flex: 1
  },
  typeTag: {
    ...typography.label,
    fontSize: 11,
    color: colors.inkTertiary
  },
  textContent: {
    ...typography.body,
    fontSize: 14,
    lineHeight: 20,
    marginTop: spacing.xs
  },
  timestamp: {
    ...typography.mono,
    fontSize: 11,
    marginTop: spacing.xs + 2
  },
  tagsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs + 2,
    marginTop: spacing.sm
  },
  catChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder
  },
  catChipText: {
    ...typography.label,
    fontSize: 11,
    color: colors.accent
  }
});
