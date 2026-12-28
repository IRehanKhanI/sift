import React, { useCallback, useMemo, useState } from "react";
import {
  Image,
  LayoutAnimation,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  View
} from "react-native";
import * as Clipboard from "expo-clipboard";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { siftApi } from "../api/client";
import { EmptyState } from "../components/EmptyState";
import { ErrorBanner } from "../components/ErrorBanner";
import { FilterChip } from "../components/FilterChip";
import { ImagePreviewModal } from "../components/ImagePreviewModal";
import { LoadingRows } from "../components/LoadingRows";
import { PrimaryButton } from "../components/PrimaryButton";
import { ScreenHeader } from "../components/ScreenHeader";
import { StatusPill } from "../components/StatusPill";
import {
  DEMO_CONTACTS,
  DEMO_ITEMS,
  getDemoReportData,
  searchDemoItems
} from "../data/staticDemoData";
import { useSiftStore } from "../store/useSiftStore";
import { colors, radii, spacing, touchTargetMin, typography } from "../theme/tokens";
import type { DateRangePreset, IngestedItemWithMeta } from "../types";
import {
  buildTextSummary,
  formatItemTypeLabel,
  formatShortTimestamp,
  getDateRangeBounds
} from "../utils/format";
import { resolveImageUrl } from "../utils/image";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export type ReportStackParamList = {
  ReportHome: undefined;
  CategoryItems: {
    categoryId: number;
    categoryName: string;
  };
  Settings: undefined;
};

const DATE_PRESETS: Array<{ value: DateRangePreset; label: string }> = [
  { value: "today", label: "Today" },
  { value: "week", label: "This Week" },
  { value: "all", label: "All Time" }
];

export function ReportScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ReportStackParamList>>();
  const backendUrl = useSiftStore((s) => s.backendUrl);
  const staticMode = useSiftStore((s) => s.staticMode);
  const setStaticMode = useSiftStore((s) => s.setStaticMode);
  const datePreset = useSiftStore((s) => s.datePreset);
  const selectedContactId = useSiftStore((s) => s.selectedContactId);
  const setDatePreset = useSiftStore((s) => s.setDatePreset);
  const setSelectedContactId = useSiftStore((s) => s.setSelectedContactId);

  const [searchQuery, setSearchQuery] = useState("");
  const [inAllExpanded, setInAllExpanded] = useState(false);
  const [copiedBanner, setCopiedBanner] = useState(false);
  const [previewItem, setPreviewItem] = useState<IngestedItemWithMeta | null>(null);

  const trimmedSearch = searchQuery.trim();
  const isSearching = trimmedSearch.length > 0;
  const bounds = useMemo(() => getDateRangeBounds(datePreset), [datePreset]);

  const healthQuery = useQuery({
    queryKey: ["health", backendUrl],
    queryFn: () => siftApi.getHealth(backendUrl),
    retry: 1,
    enabled: !staticMode
  });

  const contactsQuery = useQuery({
    queryKey: ["contacts", backendUrl],
    queryFn: () => siftApi.listContacts(backendUrl),
    retry: 1,
    enabled: !staticMode
  });

  const countsQuery = useQuery({
    queryKey: ["report-counts", backendUrl, datePreset, selectedContactId],
    queryFn: () =>
      siftApi.getCounts(backendUrl, {
        ...bounds,
        contact_id: selectedContactId
      }),
    retry: 1,
    enabled: !staticMode
  });

  const inAllQuery = useQuery({
    queryKey: ["report-in-all", backendUrl, datePreset],
    queryFn: () => siftApi.getInAllCategories(backendUrl, bounds),
    retry: 1,
    enabled: !staticMode
  });

  const allItemsQuery = useQuery({
    queryKey: ["report-all-items", backendUrl, datePreset, selectedContactId],
    queryFn: () =>
      siftApi.getAllReportItems(backendUrl, {
        ...bounds,
        contact_id: selectedContactId
      }),
    retry: 1,
    enabled: !staticMode
  });

  const searchRemoteQuery = useQuery({
    queryKey: ["report-search", backendUrl, trimmedSearch, datePreset, selectedContactId],
    queryFn: () =>
      siftApi.searchReportItems(backendUrl, trimmedSearch, {
        ...bounds,
        contact_id: selectedContactId
      }),
    retry: 1,
    enabled: !staticMode && isSearching
  });

  const demoData = useMemo(
    () => getDemoReportData(datePreset, selectedContactId),
    [datePreset, selectedContactId]
  );

  const demoSearchResults = useMemo(
    () => (staticMode && isSearching ? searchDemoItems(trimmedSearch, datePreset, selectedContactId) : []),
    [staticMode, isSearching, trimmedSearch, datePreset, selectedContactId]
  );

  const isRefreshing =
    !staticMode &&
    (healthQuery.isRefetching ||
      countsQuery.isRefetching ||
      inAllQuery.isRefetching ||
      allItemsQuery.isRefetching);

  const handleRefresh = useCallback(() => {
    if (staticMode) return;
    void healthQuery.refetch();
    void contactsQuery.refetch();
    void countsQuery.refetch();
    void inAllQuery.refetch();
    void allItemsQuery.refetch();
    if (isSearching) {
      void searchRemoteQuery.refetch();
    }
  }, [staticMode, isSearching, healthQuery, contactsQuery, countsQuery, inAllQuery, allItemsQuery, searchRemoteQuery]);

  const activeContacts = useMemo(() => {
    if (staticMode) {
      return DEMO_CONTACTS;
    }
    return (contactsQuery.data?.contacts ?? []).filter((contact) => contact.is_active);
  }, [staticMode, contactsQuery.data]);

  const selectedContactLabel = useMemo(() => {
    if (selectedContactId === null) {
      return "All contacts";
    }
    const found = activeContacts.find((c) => c.id === selectedContactId);
    return found?.display_name ?? "Selected contact";
  }, [activeContacts, selectedContactId]);

  const counts = staticMode ? demoData.counts : countsQuery.data?.counts ?? [];
  const activeCategoryTotal = counts.length;
  const inAllItems = staticMode ? demoData.inAllItems : inAllQuery.data?.items ?? [];
  const inAllCount = staticMode ? demoData.inAllItems.length : inAllQuery.data?.count ?? 0;
  const todayCount = staticMode ? demoData.todayCount : healthQuery.data?.today_count ?? 0;
  const totalCount = staticMode ? demoData.totalCount : healthQuery.data?.item_count ?? 0;

  const photoItems = useMemo(() => {
    const source = staticMode ? DEMO_ITEMS : allItemsQuery.data?.items ?? [];
    const contactFiltered =
      selectedContactId === null
        ? source
        : source.filter((item) => item.contact_id === selectedContactId);
    return contactFiltered.filter((item) => Boolean(item.local_image || item.image_url));
  }, [staticMode, allItemsQuery.data, selectedContactId]);

  const searchResults = staticMode ? demoSearchResults : searchRemoteQuery.data?.items ?? [];

  const handleCopySummary = useCallback(() => {
    const summary = buildTextSummary({
      preset: datePreset,
      contactLabel: selectedContactLabel,
      counts,
      inAllCount,
      todayCount
    });
    void Clipboard.setStringAsync(summary);
    setCopiedBanner(true);
    setTimeout(() => setCopiedBanner(false), 2200);
  }, [datePreset, selectedContactLabel, counts, inAllCount, todayCount]);

  const toggleInAll = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setInAllExpanded((prev) => !prev);
  };

  const handleSelectDate = (preset: DateRangePreset) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setDatePreset(preset);
  };

  const handleToggleDemo = async () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setSelectedContactId(null);
    await setStaticMode(!staticMode);
  };

  const serverOnline = healthQuery.isSuccess;
  const whatsappState = healthQuery.data?.whatsapp_state ?? "disconnected";
  const whatsappPill = staticMode
    ? { label: "Sample Notes Loaded", tone: "active" as const }
    : !serverOnline
      ? { label: "Server Offline", tone: "error" as const }
      : whatsappState === "connected"
        ? { label: "WhatsApp Connected", tone: "active" as const }
        : whatsappState === "qr_ready"
          ? { label: "Scan QR in Settings", tone: "warning" as const }
          : whatsappState === "connecting"
            ? { label: "WhatsApp Connecting", tone: "warning" as const }
            : { label: "WhatsApp Disconnected", tone: "error" as const };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            colors={[colors.accent]}
            tintColor={colors.accent}
          />
        }
      >
        <ScreenHeader
          title="Sift"
          subtitle={
            staticMode
              ? "Static preview with handwritten notes"
              : "Live tally from linked WhatsApp"
          }
          rightSlot={
            <View style={styles.headerActions}>
              <Pressable
                onPress={() => void handleToggleDemo()}
                accessibilityRole="button"
                accessibilityLabel={staticMode ? "Exit static preview mode" : "Enable static preview mode"}
                style={({ pressed }) => [
                  styles.modeToggle,
                  staticMode && styles.modeToggleActive,
                  pressed && styles.modeTogglePressed
                ]}
              >
                <MaterialCommunityIcons
                  name={staticMode ? "note-check-outline" : "note-text-outline"}
                  size={16}
                  color={staticMode ? colors.onAccent : colors.ink}
                />
                <Text
                  style={[
                    styles.modeToggleText,
                    staticMode && styles.modeToggleTextActive
                  ]}
                >
                  {staticMode ? "Demo On" : "Demo"}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => navigation.navigate("Settings")}
                accessibilityRole="button"
                accessibilityLabel="Open Settings"
                android_ripple={{ color: "rgba(23, 24, 26, 0.1)", borderless: true }}
                style={({ pressed }) => [styles.gearButton, pressed && styles.gearPressed]}
              >
                <MaterialCommunityIcons name="cog-outline" size={22} color={colors.ink} />
              </Pressable>
            </View>
          }
        />

        <View style={styles.searchBoxWrap}>
          <View style={styles.searchBox}>
            <MaterialCommunityIcons name="magnify" size={20} color={colors.inkTertiary} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              style={styles.searchInput}
              placeholder="Search notes, invoice #, sender, or category"
              placeholderTextColor={colors.inkTertiary}
              returnKeyType="search"
              autoCorrect={false}
            />
            {isSearching ? (
              <Pressable
                onPress={() => setSearchQuery("")}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                style={({ pressed }) => [styles.clearBtn, pressed && styles.gearPressed]}
              >
                <MaterialCommunityIcons name="close-circle" size={19} color={colors.inkTertiary} />
              </Pressable>
            ) : null}
          </View>
        </View>

        {isSearching ? (
          <View style={styles.searchResultsSection}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionHeader}>SEARCH RESULTS</Text>
              <Text style={styles.sectionMeta}>
                {searchResults.length} found for "{trimmedSearch}"
              </Text>
            </View>

            {!staticMode && searchRemoteQuery.isLoading ? (
              <LoadingRows count={3} />
            ) : searchResults.length === 0 ? (
              <EmptyState
                title={`No matches for "${trimmedSearch}"`}
                message="Try searching for a number like 402, a contact name, or a category name."
                actionLabel="Clear Search"
                onAction={() => setSearchQuery("")}
              />
            ) : (
              <View style={styles.ledgerCard}>
                {searchResults.map((item, index) => (
                  <SearchResultRow
                    key={item.id}
                    item={item}
                    baseUrl={backendUrl}
                    isLast={index === searchResults.length - 1}
                    isInAll={activeCategoryTotal > 0 && item.categories.length === activeCategoryTotal}
                    onPress={() => setPreviewItem(item)}
                  />
                ))}
              </View>
            )}
          </View>
        ) : (
          <>
            <View style={styles.statusStrip}>
              <View style={styles.statusTopRow}>
                <View style={styles.pillRow}>
                  <StatusPill
                    label={
                      staticMode
                        ? "Static Demo Mode"
                        : serverOnline
                          ? "Server Connected"
                          : "Server Disconnected"
                    }
                    tone={staticMode ? "warning" : serverOnline ? "active" : "error"}
                  />
                  <StatusPill label={whatsappPill.label} tone={whatsappPill.tone} />
                </View>
              </View>

              <View style={styles.metricsRow}>
                <View style={styles.metricCell}>
                  <Text style={styles.metricLabel}>PROCESSED TODAY</Text>
                  <Text style={styles.metricValue}>{todayCount}</Text>
                </View>
                <View style={styles.metricDivider} />
                <View style={styles.metricCell}>
                  <Text style={styles.metricLabel}>TOTAL LOGGED</Text>
                  <Text style={styles.metricValue}>{totalCount}</Text>
                </View>
                <View style={styles.metricDivider} />
                <View style={styles.metricCell}>
                  <Text style={styles.metricLabel}>PHOTOS</Text>
                  <Text style={styles.metricValue}>{photoItems.length}</Text>
                </View>
              </View>
            </View>

            <View style={styles.filtersSection}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {DATE_PRESETS.map((preset) => (
                  <FilterChip
                    key={preset.value}
                    label={preset.label}
                    selected={datePreset === preset.value}
                    onPress={() => handleSelectDate(preset.value)}
                  />
                ))}
              </ScrollView>

              {activeContacts.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipRow}
                >
                  <FilterChip
                    label="All contacts"
                    selected={selectedContactId === null}
                    onPress={() => setSelectedContactId(null)}
                  />
                  {activeContacts.map((contact) => (
                    <FilterChip
                      key={contact.id}
                      label={contact.display_name}
                      selected={selectedContactId === contact.id}
                      onPress={() => setSelectedContactId(contact.id)}
                    />
                  ))}
                </ScrollView>
              ) : null}
            </View>

            {!staticMode && countsQuery.isError ? (
              <ErrorBanner
                title="Cannot reach local backend"
                message={`Start the Bun server at ${backendUrl} or tap Demo above to preview handwritten notes.`}
                onRetry={handleRefresh}
              />
            ) : null}

            <View style={styles.inAllCard}>
              <Pressable
                onPress={toggleInAll}
                accessibilityRole="button"
                accessibilityState={{ expanded: inAllExpanded }}
                android_ripple={{ color: "rgba(15, 92, 77, 0.12)" }}
                style={({ pressed }) => [styles.inAllHeader, pressed && styles.inAllPressed]}
              >
                <View style={styles.inAllTextCol}>
                  <Text style={styles.inAllEyebrow}>CROSS-MATCH</Text>
                  <Text style={styles.inAllTitle}>Present in All Categories</Text>
                  <Text style={styles.inAllHint}>
                    {inAllExpanded
                      ? "Tap a note to zoom, or tap header to collapse"
                      : "Tap to view matching handwritten notes"}
                  </Text>
                </View>
                <View style={styles.inAllRight}>
                  <View style={styles.inAllBadge}>
                    <Text style={styles.inAllCount}>{inAllCount}</Text>
                  </View>
                  <MaterialCommunityIcons
                    name={inAllExpanded ? "chevron-up" : "chevron-down"}
                    size={20}
                    color={colors.accent}
                  />
                </View>
              </Pressable>

              {inAllExpanded ? (
                <View style={styles.inAllList}>
                  {inAllItems.length === 0 ? (
                    <Text style={styles.inAllEmpty}>
                      No messages belong to every active category in this range yet.
                    </Text>
                  ) : (
                    inAllItems.map((item, index) => (
                      <InAllItemRow
                        key={item.id}
                        item={item}
                        baseUrl={backendUrl}
                        isLast={index === inAllItems.length - 1}
                        onPress={() => setPreviewItem(item)}
                      />
                    ))
                  )}
                </View>
              ) : null}
            </View>

            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionHeader}>CATEGORY COUNTS</Text>
              <Text style={styles.sectionMeta}>
                {counts.length} active · tap to inspect
              </Text>
            </View>

            {!staticMode && countsQuery.isLoading ? (
              <LoadingRows count={4} />
            ) : counts.length === 0 ? (
              <EmptyState
                title="No AI categories yet"
                message="Send a message from a whitelisted contact, or switch on Demo mode to preview handwritten notes."
                actionLabel="Try Static Demo"
                onAction={() => void handleToggleDemo()}
              />
            ) : (
              <View style={styles.ledgerCard}>
                {counts.map((row, index) => (
                  <Pressable
                    key={row.category_id}
                    onPress={() =>
                      navigation.navigate("CategoryItems", {
                        categoryId: row.category_id,
                        categoryName: row.category_name
                      })
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`${row.category_name}, ${row.count} items. Tap to view items.`}
                    android_ripple={{ color: "rgba(23, 24, 26, 0.06)" }}
                    style={({ pressed }) => [
                      styles.ledgerRow,
                      index === counts.length - 1 && styles.ledgerRowLast,
                      pressed && styles.ledgerRowPressed
                    ]}
                  >
                    <View style={styles.ledgerLabelCol}>
                      <Text style={styles.ledgerName}>{row.category_name}</Text>
                      {row.category_description ? (
                        <Text style={styles.ledgerDesc} numberOfLines={1}>
                          {row.category_description}
                        </Text>
                      ) : null}
                    </View>
                    <View style={styles.ledgerCountWrap}>
                      <Text style={styles.ledgerCount}>{row.count}</Text>
                      <MaterialCommunityIcons
                        name="chevron-right"
                        size={20}
                        color={colors.inkTertiary}
                      />
                    </View>
                  </Pressable>
                ))}
              </View>
            )}

            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionHeader}>CAPTURED PHOTOS</Text>
              <Text style={styles.sectionMeta}>
                {photoItems.length} {photoItems.length === 1 ? "image" : "images"} · tap to zoom
              </Text>
            </View>

            {photoItems.length === 0 ? (
              <EmptyState
                title="No captured photos yet"
                message="Incoming WhatsApp images and handwritten notes will appear here in a clean photo grid."
              />
            ) : (
              <View style={styles.photoGrid}>
                {photoItems.map((item) => {
                  const remoteUrl = resolveImageUrl(backendUrl, item.image_url);
                  const imgSource = item.local_image
                    ? item.local_image
                    : remoteUrl
                      ? { uri: remoteUrl }
                      : null;
                  if (!imgSource) return null;
                  const isInAll =
                    activeCategoryTotal > 0 && item.categories.length === activeCategoryTotal;

                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => setPreviewItem(item)}
                      accessibilityRole="imagebutton"
                      accessibilityLabel={`${item.contact_display_name}, ${item.text_content ?? "Photo note"}`}
                      style={({ pressed }) => [
                        styles.photoTile,
                        pressed && styles.photoTilePressed
                      ]}
                    >
                      <Image source={imgSource} style={styles.photoTileImage} resizeMode="cover" />
                      {isInAll ? (
                        <View style={styles.photoAllBadge}>
                          <Text style={styles.photoAllBadgeText}>ALL</Text>
                        </View>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            )}

            <View style={styles.copyBlock}>
              <PrimaryButton
                label={copiedBanner ? "Summary Copied to Clipboard" : "Copy Text Summary"}
                onPress={handleCopySummary}
                variant="primary"
                disabled={counts.length === 0 && !healthQuery.isSuccess && !staticMode}
              />
            </View>
          </>
        )}
      </ScrollView>

      <ImagePreviewModal
        item={previewItem}
        baseUrl={backendUrl}
        onClose={() => setPreviewItem(null)}
      />
    </SafeAreaView>
  );
}

function SearchResultRow({
  item,
  baseUrl,
  isLast,
  isInAll,
  onPress
}: {
  item: IngestedItemWithMeta;
  baseUrl: string;
  isLast: boolean;
  isInAll: boolean;
  onPress: () => void;
}) {
  const remoteUrl = resolveImageUrl(baseUrl, item.image_url);
  const thumbSource = item.local_image
    ? item.local_image
    : remoteUrl
      ? { uri: remoteUrl }
      : null;

  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: "rgba(15, 92, 77, 0.08)" }}
      style={({ pressed }) => [
        styles.inAllItem,
        isLast && styles.ledgerRowLast,
        pressed && styles.ledgerRowPressed
      ]}
    >
      {thumbSource ? (
        <Image source={thumbSource} style={styles.inAllThumb} resizeMode="cover" />
      ) : (
        <View style={styles.inAllThumbPlaceholder}>
          <MaterialCommunityIcons name="text-box-outline" size={22} color={colors.inkTertiary} />
        </View>
      )}
      <View style={styles.inAllItemBody}>
        <View style={styles.inAllSenderRow}>
          <Text style={styles.inAllItemSender}>{item.contact_display_name}</Text>
          <Text style={styles.inAllTypeTag}>{formatShortTimestamp(item.received_at)}</Text>
        </View>
        <Text style={styles.inAllItemText} numberOfLines={2}>
          {item.text_content ?? "Handwritten note image"}
        </Text>
        <View style={styles.whereWrap}>
          {isInAll ? (
            <View style={styles.allMatchChip}>
              <Text style={styles.allMatchChipText}>Present in All</Text>
            </View>
          ) : null}
          {item.categories.map((cat) => (
            <View key={cat} style={styles.whereChip}>
              <Text style={styles.whereChipText}>{cat}</Text>
            </View>
          ))}
        </View>
      </View>
    </Pressable>
  );
}

function InAllItemRow({
  item,
  baseUrl,
  isLast,
  onPress
}: {
  item: IngestedItemWithMeta;
  baseUrl: string;
  isLast: boolean;
  onPress: () => void;
}) {
  const remoteUrl = resolveImageUrl(baseUrl, item.image_url);
  const thumbSource = item.local_image
    ? item.local_image
    : remoteUrl
      ? { uri: remoteUrl }
      : null;

  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: "rgba(15, 92, 77, 0.08)" }}
      style={({ pressed }) => [
        styles.inAllItem,
        isLast && styles.ledgerRowLast,
        pressed && styles.ledgerRowPressed
      ]}
    >
      {thumbSource ? (
        <Image source={thumbSource} style={styles.inAllThumb} resizeMode="cover" />
      ) : (
        <View style={styles.inAllThumbPlaceholder}>
          <MaterialCommunityIcons name="text-box-outline" size={22} color={colors.inkTertiary} />
        </View>
      )}
      <View style={styles.inAllItemBody}>
        <View style={styles.inAllSenderRow}>
          <Text style={styles.inAllItemSender}>{item.contact_display_name}</Text>
          <Text style={styles.inAllTypeTag}>{formatItemTypeLabel(item.item_type)}</Text>
        </View>
        <Text style={styles.inAllItemText} numberOfLines={2}>
          {item.text_content ?? "Handwritten note image"}
        </Text>
        <Text style={styles.inAllItemTime}>{formatShortTimestamp(item.received_at)}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.canvas
  },
  scroll: {
    flex: 1
  },
  content: {
    paddingBottom: spacing.xl
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm
  },
  modeToggle: {
    minHeight: 40,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    flexDirection: "row",
    alignItems: "center",
    gap: 6
  },
  modeToggleActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent
  },
  modeTogglePressed: {
    opacity: 0.85
  },
  modeToggleText: {
    ...typography.label,
    color: colors.ink
  },
  modeToggleTextActive: {
    color: colors.onAccent
  },
  gearButton: {
    width: touchTargetMin - 4,
    height: touchTargetMin - 4,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center"
  },
  gearPressed: {
    backgroundColor: colors.surfacePressed
  },
  searchBoxWrap: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm
  },
  searchBox: {
    minHeight: touchTargetMin,
    paddingHorizontal: spacing.md - 2,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: colors.ink,
    paddingVertical: spacing.sm
  },
  clearBtn: {
    width: 32,
    height: 32,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center"
  },
  searchResultsSection: {
    paddingBottom: spacing.md
  },
  whereWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
    marginTop: spacing.xs + 2
  },
  allMatchChip: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: colors.accent
  },
  allMatchChipText: {
    ...typography.label,
    fontSize: 10,
    color: colors.onAccent
  },
  whereChip: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder
  },
  whereChipText: {
    ...typography.label,
    fontSize: 10,
    color: colors.accent
  },
  statusStrip: {
    marginHorizontal: spacing.md,
    marginTop: spacing.xs,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden"
  },
  statusTopRow: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border
  },
  pillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  metricsRow: {
    flexDirection: "row",
    alignItems: "center"
  },
  metricCell: {
    flex: 1,
    paddingVertical: spacing.md - 2,
    paddingHorizontal: spacing.sm,
    alignItems: "center"
  },
  metricDivider: {
    width: StyleSheet.hairlineWidth,
    height: 36,
    backgroundColor: colors.border
  },
  metricLabel: {
    ...typography.label,
    fontSize: 10,
    letterSpacing: 0.6,
    color: colors.inkTertiary
  },
  metricValue: {
    ...typography.countRow,
    fontSize: 26,
    lineHeight: 30,
    marginTop: 2
  },
  filtersSection: {
    marginTop: spacing.md,
    gap: spacing.sm
  },
  chipRow: {
    paddingHorizontal: spacing.md,
    gap: spacing.sm
  },
  inAllCard: {
    marginHorizontal: spacing.md,
    marginTop: spacing.lg,
    backgroundColor: colors.accentSoft,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    overflow: "hidden"
  },
  inAllHeader: {
    minHeight: touchTargetMin + 24,
    padding: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm
  },
  inAllPressed: {
    backgroundColor: "#DAEBE5"
  },
  inAllTextCol: {
    flex: 1
  },
  inAllEyebrow: {
    ...typography.label,
    fontSize: 11,
    letterSpacing: 0.8,
    color: colors.accent
  },
  inAllTitle: {
    ...typography.rowTitle,
    fontSize: 17,
    color: colors.accent,
    marginTop: 2
  },
  inAllHint: {
    ...typography.bodySmall,
    color: colors.inkSecondary,
    marginTop: 2
  },
  inAllRight: {
    alignItems: "center",
    gap: 4
  },
  inAllBadge: {
    minWidth: 48,
    height: 40,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radii.md,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center"
  },
  inAllCount: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    color: colors.onAccent
  },
  inAllList: {
    borderTopWidth: 1,
    borderTopColor: colors.accentBorder,
    backgroundColor: colors.surface
  },
  inAllEmpty: {
    ...typography.bodySmall,
    padding: spacing.md
  },
  inAllItem: {
    flexDirection: "row",
    padding: spacing.md,
    gap: spacing.sm + 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border
  },
  inAllThumb: {
    width: 68,
    height: 68,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceSubtle,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border
  },
  inAllThumbPlaceholder: {
    width: 68,
    height: 68,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceSubtle,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center"
  },
  inAllItemBody: {
    flex: 1,
    justifyContent: "center"
  },
  inAllSenderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm
  },
  inAllItemSender: {
    ...typography.label,
    fontSize: 13,
    color: colors.ink
  },
  inAllTypeTag: {
    ...typography.label,
    fontSize: 10,
    color: colors.inkTertiary
  },
  inAllItemText: {
    ...typography.bodySmall,
    color: colors.ink,
    marginTop: 3
  },
  inAllItemTime: {
    ...typography.mono,
    fontSize: 11,
    marginTop: 4
  },
  sectionHeaderRow: {
    marginHorizontal: spacing.md,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  sectionHeader: {
    ...typography.sectionTitle
  },
  sectionMeta: {
    ...typography.label,
    color: colors.inkTertiary
  },
  ledgerCard: {
    marginHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden"
  },
  ledgerRow: {
    minHeight: touchTargetMin + 20,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border
  },
  ledgerRowLast: {
    borderBottomWidth: 0
  },
  ledgerRowPressed: {
    backgroundColor: colors.surfacePressed
  },
  ledgerLabelCol: {
    flex: 1
  },
  ledgerName: {
    ...typography.rowTitle
  },
  ledgerDesc: {
    ...typography.bodySmall,
    marginTop: 2
  },
  ledgerCountWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4
  },
  ledgerCount: {
    ...typography.countRow,
    minWidth: 32,
    textAlign: "right"
  },
  photoGrid: {
    marginHorizontal: spacing.md,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 3,
    borderRadius: radii.md,
    overflow: "hidden"
  },
  photoTile: {
    width: "32.6%",
    aspectRatio: 1,
    backgroundColor: colors.surfaceSubtle,
    position: "relative"
  },
  photoTilePressed: {
    opacity: 0.78
  },
  photoTileImage: {
    width: "100%",
    height: "100%"
  },
  photoAllBadge: {
    position: "absolute",
    top: 6,
    right: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.sm,
    backgroundColor: colors.accent
  },
  photoAllBadgeText: {
    fontSize: 9,
    lineHeight: 12,
    fontWeight: "700",
    letterSpacing: 0.5,
    color: colors.onAccent
  },
  copyBlock: {
    marginHorizontal: spacing.md,
    marginTop: spacing.lg
  }
});
