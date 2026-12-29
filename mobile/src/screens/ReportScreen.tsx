import React, { useCallback, useMemo, useState } from "react";
import {
  Image,
  LayoutAnimation,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  UIManager,
  View
} from "react-native";
import * as Clipboard from "expo-clipboard";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useQuery } from "@tanstack/react-query";
import {
  Button,
  Chip,
  Divider,
  IconButton,
  Searchbar,
  SegmentedButtons,
  Surface,
  Text
} from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { siftApi } from "../api/client";
import { EmptyState } from "../components/EmptyState";
import { ErrorBanner } from "../components/ErrorBanner";
import { FilterSheet } from "../components/FilterSheet";
import { ImagePreviewModal } from "../components/ImagePreviewModal";
import { LoadingRows } from "../components/LoadingRows";
import { PrimaryButton } from "../components/PrimaryButton";
import { ScreenHeader } from "../components/ScreenHeader";
import { SetupGuideCard } from "../components/SetupGuideCard";
import { StatusPill } from "../components/StatusPill";
import { useSiftStore } from "../store/useSiftStore";
import {
  colors,
  getCategoryAccentColor,
  radii,
  spacing,
  touchTargetMin,
  typography
} from "../theme/tokens";
import type { DateRangePreset, IngestedItemWithMeta } from "../types";
import {
  buildTextSummary,
  formatCost,
  formatItemTypeLabel,
  formatShortTimestamp,
  formatSlipDateLabel,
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

export function ReportScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ReportStackParamList>>();
  const backendUrl = useSiftStore((s) => s.backendUrl);
  const guideDismissed = useSiftStore((s) => s.guideDismissed);
  const setGuideDismissed = useSiftStore((s) => s.setGuideDismissed);
  const datePreset = useSiftStore((s) => s.datePreset);
  const selectedContactId = useSiftStore((s) => s.selectedContactId);
  const selectedSlipDate = useSiftStore((s) => s.selectedSlipDate);
  const needsReviewOnly = useSiftStore((s) => s.needsReviewOnly);
  const setDatePreset = useSiftStore((s) => s.setDatePreset);
  const setSelectedContactId = useSiftStore((s) => s.setSelectedContactId);
  const setSelectedSlipDate = useSiftStore((s) => s.setSelectedSlipDate);
  const setNeedsReviewOnly = useSiftStore((s) => s.setNeedsReviewOnly);

  const [searchQuery, setSearchQuery] = useState("");
  const [filterSheetVisible, setFilterSheetVisible] = useState(false);
  const [inAllExpanded, setInAllExpanded] = useState(false);
  const [copiedBanner, setCopiedBanner] = useState(false);
  const [previewItem, setPreviewItem] = useState<IngestedItemWithMeta | null>(null);

  const trimmedSearch = searchQuery.trim();
  const isSearching = trimmedSearch.length > 0;
  const bounds = useMemo(() => getDateRangeBounds(datePreset), [datePreset]);

  const sharedFilters = useMemo(
    () => ({
      ...bounds,
      contact_id: selectedContactId,
      slip_date: selectedSlipDate,
      needs_review: needsReviewOnly
    }),
    [bounds, selectedContactId, selectedSlipDate, needsReviewOnly]
  );

  const healthQuery = useQuery({
    queryKey: ["health", backendUrl],
    queryFn: () => siftApi.getHealth(backendUrl),
    retry: 1,
    staleTime: 0,
    refetchInterval: 8000
  });

  const contactsQuery = useQuery({
    queryKey: ["contacts", backendUrl],
    queryFn: () => siftApi.listContacts(backendUrl),
    retry: 1
  });

  const countsQuery = useQuery({
    queryKey: [
      "report-counts",
      backendUrl,
      datePreset,
      selectedContactId,
      selectedSlipDate,
      needsReviewOnly
    ],
    queryFn: () => siftApi.getCounts(backendUrl, sharedFilters),
    retry: 1,
    staleTime: 0,
    refetchInterval: 8000
  });

  const inAllQuery = useQuery({
    queryKey: [
      "report-in-all",
      backendUrl,
      datePreset,
      selectedContactId,
      selectedSlipDate,
      needsReviewOnly
    ],
    queryFn: () => siftApi.getInAllCategories(backendUrl, sharedFilters),
    retry: 1,
    staleTime: 0,
    refetchInterval: 10000
  });

  const allItemsQuery = useQuery({
    queryKey: [
      "report-all-items",
      backendUrl,
      datePreset,
      selectedContactId,
      selectedSlipDate,
      needsReviewOnly
    ],
    queryFn: () => siftApi.getAllReportItems(backendUrl, sharedFilters),
    retry: 1,
    staleTime: 0,
    refetchInterval: 10000
  });

  const searchRemoteQuery = useQuery({
    queryKey: [
      "report-search",
      backendUrl,
      trimmedSearch,
      datePreset,
      selectedContactId,
      selectedSlipDate,
      needsReviewOnly
    ],
    queryFn: () => siftApi.searchReportItems(backendUrl, trimmedSearch, sharedFilters),
    retry: 1,
    enabled: isSearching
  });

  const isRefreshing =
    healthQuery.isRefetching ||
    countsQuery.isRefetching ||
    inAllQuery.isRefetching ||
    allItemsQuery.isRefetching;

  const handleRefresh = useCallback(() => {
    void healthQuery.refetch();
    void contactsQuery.refetch();
    void countsQuery.refetch();
    void inAllQuery.refetch();
    void allItemsQuery.refetch();
    if (isSearching) {
      void searchRemoteQuery.refetch();
    }
  }, [
    isSearching,
    healthQuery,
    contactsQuery,
    countsQuery,
    inAllQuery,
    allItemsQuery,
    searchRemoteQuery
  ]);

  const activeContacts = useMemo(() => {
    return (contactsQuery.data?.contacts ?? []).filter((contact) => contact.is_active);
  }, [contactsQuery.data]);

  const selectedContactLabel = useMemo(() => {
    if (selectedContactId === null) return "All contacts";
    return activeContacts.find((c) => c.id === selectedContactId)?.display_name ?? "Contact";
  }, [activeContacts, selectedContactId]);

  const counts = countsQuery.data?.counts ?? [];
  const grandTotal = countsQuery.data?.grand_total ?? {
    entry_count: 0,
    total_cost: 0,
    needs_review_count: 0
  };
  const availableSlipDates = countsQuery.data?.available_slip_dates ?? [];
  const activeCategoryTotal = counts.length;
  const inAllItems = inAllQuery.data?.items ?? [];
  const inAllCount = inAllQuery.data?.count ?? 0;
  const todayCount = healthQuery.data?.today_count ?? 0;
  const totalProcessedItems = healthQuery.data?.item_count ?? 0;

  const photoItems = useMemo(() => {
    const source = allItemsQuery.data?.items ?? [];
    return source.filter((item) => Boolean(item.image_url));
  }, [allItemsQuery.data]);

  const searchResults = searchRemoteQuery.data?.items ?? [];

  const activeFilterCount =
    (selectedContactId !== null ? 1 : 0) +
    (selectedSlipDate !== null ? 1 : 0) +
    (needsReviewOnly ? 1 : 0);

  const resetAllFilters = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setDatePreset("today");
    setSelectedContactId(null);
    setSelectedSlipDate(null);
    setNeedsReviewOnly(false);
  };

  const handleCopySummary = useCallback(() => {
    const summary = buildTextSummary({
      preset: datePreset,
      contactLabel: selectedContactLabel,
      slipDateLabel: selectedSlipDate ? formatSlipDateLabel(selectedSlipDate) : null,
      needsReviewOnly,
      counts,
      grandTotal,
      inAllCount,
      todayCount
    });
    void Clipboard.setStringAsync(summary);
    setCopiedBanner(true);
    setTimeout(() => setCopiedBanner(false), 2200);
  }, [
    datePreset,
    selectedContactLabel,
    selectedSlipDate,
    needsReviewOnly,
    counts,
    grandTotal,
    inAllCount,
    todayCount
  ]);

  const toggleInAll = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setInAllExpanded((prev) => !prev);
  };

  const handleSelectDate = (preset: DateRangePreset) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setDatePreset(preset);
  };

  const handleOpenContactsTab = useCallback(() => {
    const parentNav = navigation.getParent<{ navigate: (name: string) => void }>();
    parentNav?.navigate("Contacts");
  }, [navigation]);

  const handleDismissGuide = useCallback(() => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    void setGuideDismissed(true);
  }, [setGuideDismissed]);

  const serverOnline = healthQuery.isSuccess;
  const whatsappState = healthQuery.data?.whatsapp_state ?? "disconnected";
  const whatsappConnected = serverOnline && whatsappState === "connected";
  const heroStatusLabel = !serverOnline
    ? "Server Offline"
    : whatsappState === "connected"
      ? "WhatsApp Live"
      : whatsappState === "awaiting_pairing_code"
        ? "Pairing Required"
        : whatsappState === "connecting"
          ? "Connecting..."
          : "Link in Settings";

  const showSetupGuide = !guideDismissed && !isSearching;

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
          subtitle="Exact slip count ledger"
          rightSlot={
            <IconButton
              icon="cog-outline"
              size={24}
              iconColor={colors.ink}
              containerColor={colors.surfaceLow}
              onPress={() => navigation.navigate("Settings")}
              accessibilityLabel="Open Settings"
            />
          }
        />

        <Surface elevation={2} style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <StatusPill
              label={heroStatusLabel}
              tone={
                whatsappConnected
                  ? "inverted"
                  : !serverOnline
                    ? "error"
                    : "warning"
              }
            />
            {grandTotal.needs_review_count > 0 ? (
              <Pressable
                onPress={() => setNeedsReviewOnly(!needsReviewOnly)}
                accessibilityRole="button"
                accessibilityLabel="Filter by entries needing review"
                style={({ pressed }) => [
                  styles.heroReviewPill,
                  pressed && styles.pressedFade
                ]}
              >
                <MaterialCommunityIcons
                  name="alert-circle-outline"
                  size={14}
                  color={colors.amberOnSoft}
                />
                <Text style={styles.heroReviewText}>
                  {`${grandTotal.needs_review_count} Review`}
                </Text>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.heroMainRow}>
            <View style={styles.heroCostBlock}>
              <Text style={styles.heroLabel}>TOTAL COST</Text>
              <Text style={styles.heroCostValue}>{formatCost(grandTotal.total_cost)}</Text>
            </View>
            <View style={styles.heroStatsRight}>
              <View style={styles.heroStatItem}>
                <Text style={styles.heroStatValue}>{grandTotal.entry_count}</Text>
                <Text style={styles.heroStatLabel}>entries</Text>
              </View>
              <View style={styles.heroStatDivider} />
              <View style={styles.heroStatItem}>
                <Text style={styles.heroStatValue}>{todayCount}</Text>
                <Text style={styles.heroStatLabel}>today</Text>
              </View>
            </View>
          </View>
        </Surface>

        {showSetupGuide ? (
          <SetupGuideCard
            serverOnline={serverOnline}
            whatsappConnected={whatsappConnected}
            hasActiveContact={activeContacts.length > 0}
            hasProcessedItem={totalProcessedItems > 0}
            backendUrl={backendUrl}
            onOpenSettings={() => navigation.navigate("Settings")}
            onOpenContacts={handleOpenContactsTab}
            onDismiss={handleDismissGuide}
          />
        ) : null}

        <View style={styles.searchWrap}>
          <Searchbar
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search entry, slip #, sender, or category"
            placeholderTextColor={colors.inkTertiary}
            iconColor={colors.inkSecondary}
            inputStyle={styles.searchInput}
            style={styles.searchBar}
            elevation={0}
            autoCorrect={false}
          />
        </View>

        <View style={styles.controlsRow}>
          <SegmentedButtons
            value={datePreset}
            onValueChange={(value) => handleSelectDate(value as DateRangePreset)}
            style={styles.segmented}
            density="medium"
            theme={{
              colors: {
                secondaryContainer: colors.accentSoft,
                onSecondaryContainer: colors.accentOnSoft,
                outline: colors.borderStrong,
                onSurface: colors.inkSecondary
              }
            }}
            buttons={[
              { value: "today", label: "Today" },
              { value: "week", label: "Week" },
              { value: "all", label: "All" }
            ]}
          />

          <Button
            mode={activeFilterCount > 0 ? "contained" : "contained-tonal"}
            icon="tune-variant"
            onPress={() => setFilterSheetVisible(true)}
            buttonColor={activeFilterCount > 0 ? colors.accent : colors.surfaceLow}
            textColor={activeFilterCount > 0 ? colors.onAccent : colors.ink}
            contentStyle={styles.filterBtnContent}
            labelStyle={styles.filterBtnLabel}
            style={styles.filterBtn}
            accessibilityLabel="Open filters"
          >
            {activeFilterCount > 0 ? `Filters (${activeFilterCount})` : "Filters"}
          </Button>
        </View>

        {activeFilterCount > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.activeFiltersRow}
          >
            {needsReviewOnly ? (
              <Chip
                compact
                closeIcon="close"
                onClose={() => setNeedsReviewOnly(false)}
                style={styles.activeFilterChipAmber}
                textStyle={styles.activeFilterTextAmber}
              >
                Needs Review
              </Chip>
            ) : null}
            {selectedSlipDate ? (
              <Chip
                compact
                closeIcon="close"
                onClose={() => setSelectedSlipDate(null)}
                style={styles.activeFilterChip}
                textStyle={styles.activeFilterText}
              >
                {`Slip ${formatSlipDateLabel(selectedSlipDate)}`}
              </Chip>
            ) : null}
            {selectedContactId !== null ? (
              <Chip
                compact
                closeIcon="close"
                onClose={() => setSelectedContactId(null)}
                style={styles.activeFilterChip}
                textStyle={styles.activeFilterText}
              >
                {selectedContactLabel}
              </Chip>
            ) : null}
            <Button
              mode="text"
              compact
              onPress={resetAllFilters}
              textColor={colors.accent}
            >
              Clear all
            </Button>
          </ScrollView>
        ) : null}

        {isSearching ? (
          <View style={styles.searchResultsSection}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionHeader}>SEARCH RESULTS</Text>
              <Text style={styles.sectionMeta}>{`${searchResults.length} matches`}</Text>
            </View>

            {searchRemoteQuery.isLoading ? (
              <LoadingRows count={3} />
            ) : searchResults.length === 0 ? (
              <EmptyState
                title={`No matches for "${trimmedSearch}"`}
                message="Try a slip ref, digit entry like 510, a contact name, or clear filters."
                actionLabel="Clear Search"
                onAction={() => setSearchQuery("")}
              />
            ) : (
              <Surface elevation={1} style={styles.ledgerCard}>
                {searchResults.map((item, index) => (
                  <View key={item.id}>
                    {index > 0 ? <Divider style={styles.divider} /> : null}
                    <SearchResultRow
                      item={item}
                      baseUrl={backendUrl}
                      isInAll={
                        activeCategoryTotal > 0 && item.categories.length === activeCategoryTotal
                      }
                      onPress={() => setPreviewItem(item)}
                    />
                  </View>
                ))}
              </Surface>
            )}
          </View>
        ) : (
          <>
            {countsQuery.isError ? (
              <ErrorBanner
                title="Cannot reach backend"
                message={`Check ${backendUrl} in Settings and verify the server is running.`}
                onRetry={handleRefresh}
              />
            ) : null}

            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionHeader}>CATEGORY TALLY</Text>
              <Text style={styles.sectionMeta}>ENTRIES  ·  COST</Text>
            </View>

            {countsQuery.isLoading ? (
              <LoadingRows count={5} />
            ) : counts.length === 0 ? (
              <EmptyState
                title="No categories active"
                message="Enable categories in the Categories tab or check your backend connection."
                actionLabel="Open Settings"
                onAction={() => navigation.navigate("Settings")}
              />
            ) : (
              <Surface elevation={1} style={styles.ledgerCard}>
                {counts.map((row, index) => {
                  const dotColor = getCategoryAccentColor(row.category_name);
                  const hasData = row.entry_count > 0;
                  return (
                    <View key={row.category_id}>
                      {index > 0 ? <Divider style={styles.divider} /> : null}
                      <Pressable
                        onPress={() =>
                          navigation.navigate("CategoryItems", {
                            categoryId: row.category_id,
                            categoryName: row.category_name
                          })
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`${row.category_name}, ${row.entry_count} entries, total cost ${formatCost(row.total_cost)}.`}
                        android_ripple={{ color: "rgba(11, 93, 75, 0.08)" }}
                        style={({ pressed }) => [
                          styles.ledgerRow,
                          pressed && styles.ledgerRowPressed
                        ]}
                      >
                        <View style={[styles.catDot, { backgroundColor: dotColor }]} />
                        <View style={styles.ledgerLabelCol}>
                          <View style={styles.ledgerTitleRow}>
                            <Text
                              style={[
                                styles.ledgerName,
                                !hasData && styles.ledgerNameMuted
                              ]}
                            >
                              {row.category_name}
                            </Text>
                            {row.needs_review_count > 0 ? (
                              <View style={styles.inlineReviewBadge}>
                                <Text style={styles.inlineReviewText}>
                                  {`${row.needs_review_count} review`}
                                </Text>
                              </View>
                            ) : null}
                          </View>
                          {row.category_description ? (
                            <Text style={styles.ledgerDesc} numberOfLines={1}>
                              {row.category_description}
                            </Text>
                          ) : null}
                        </View>
                        <View style={styles.ledgerNumbers}>
                          <Text
                            style={[
                              styles.entryCountText,
                              !hasData && styles.zeroNumber
                            ]}
                          >
                            {row.entry_count}
                          </Text>
                          <Text
                            style={[
                              styles.costText,
                              !hasData && styles.zeroNumber
                            ]}
                          >
                            {formatCost(row.total_cost)}
                          </Text>
                          <MaterialCommunityIcons
                            name="chevron-right"
                            size={18}
                            color={colors.inkTertiary}
                          />
                        </View>
                      </Pressable>
                    </View>
                  );
                })}

                <View style={styles.grandTotalRow}>
                  <View style={styles.ledgerLabelCol}>
                    <Text style={styles.grandTotalLabel}>Grand Total</Text>
                    <Text style={styles.grandTotalSub}>
                      {`Exact SQL tally across ${counts.length} categories`}
                    </Text>
                  </View>
                  <View style={styles.ledgerNumbers}>
                    <Text style={styles.grandTotalNumber}>{grandTotal.entry_count}</Text>
                    <Text style={styles.grandTotalCost}>
                      {formatCost(grandTotal.total_cost)}
                    </Text>
                    <View style={styles.chevronSpacer} />
                  </View>
                </View>
              </Surface>
            )}

            <Surface elevation={1} style={styles.inAllCard}>
              <Pressable
                onPress={toggleInAll}
                accessibilityRole="button"
                accessibilityState={{ expanded: inAllExpanded }}
                android_ripple={{ color: "rgba(27, 73, 101, 0.12)" }}
                style={({ pressed }) => [
                  styles.inAllHeader,
                  pressed && styles.inAllPressed
                ]}
              >
                <View style={styles.inAllTextCol}>
                  <Text style={styles.inAllTitle}>Present in All Categories</Text>
                  <Text style={styles.inAllHint}>
                    {inAllExpanded
                      ? "Tap a slip to inspect entries"
                      : "Slips containing every active category"}
                  </Text>
                </View>
                <View style={styles.inAllRight}>
                  <View style={styles.inAllBadge}>
                    <Text style={styles.inAllCount}>{inAllCount}</Text>
                  </View>
                  <MaterialCommunityIcons
                    name={inAllExpanded ? "chevron-up" : "chevron-down"}
                    size={20}
                    color={colors.slate}
                  />
                </View>
              </Pressable>

              {inAllExpanded ? (
                <View style={styles.inAllList}>
                  {inAllItems.length === 0 ? (
                    <Text style={styles.inAllEmpty}>
                      No slips span every active category in this range.
                    </Text>
                  ) : (
                    inAllItems.map((item, index) => (
                      <View key={item.id}>
                        {index > 0 ? <Divider style={styles.divider} /> : null}
                        <InAllItemRow
                          item={item}
                          baseUrl={backendUrl}
                          onPress={() => setPreviewItem(item)}
                        />
                      </View>
                    ))
                  )}
                </View>
              ) : null}
            </Surface>

            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionHeader}>CAPTURED SLIP PHOTOS</Text>
              <Text style={styles.sectionMeta}>
                {`${photoItems.length} ${photoItems.length === 1 ? "photo" : "photos"}`}
              </Text>
            </View>

            {photoItems.length === 0 ? (
              <EmptyState
                title="No slip photos yet"
                message="Photos sent from whitelisted WhatsApp contacts appear here in a 3-column gallery."
              />
            ) : (
              <View style={styles.photoGrid}>
                {photoItems.map((item) => {
                  const remoteUrl = resolveImageUrl(backendUrl, item.image_url);
                  if (!remoteUrl) return null;
                  const isInAll =
                    activeCategoryTotal > 0 && item.categories.length === activeCategoryTotal;

                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => setPreviewItem(item)}
                      accessibilityRole="imagebutton"
                      accessibilityLabel={`${item.contact_display_name}, slip ${item.slip_ref ?? ""}`}
                      style={({ pressed }) => [
                        styles.photoTile,
                        pressed && styles.pressedFade
                      ]}
                    >
                      <Image
                        source={{ uri: remoteUrl }}
                        style={styles.photoTileImage}
                        resizeMode="cover"
                      />
                      {item.needs_review ? (
                        <View style={styles.photoReviewBadge}>
                          <Text style={styles.photoBadgeText}>REVIEW</Text>
                        </View>
                      ) : isInAll ? (
                        <View style={styles.photoAllBadge}>
                          <Text style={styles.photoBadgeText}>ALL</Text>
                        </View>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            )}

            <View style={styles.copyBlock}>
              <PrimaryButton
                label={copiedBanner ? "Summary Copied" : "Copy Text Summary"}
                icon={copiedBanner ? "check" : "content-copy"}
                onPress={handleCopySummary}
                variant="primary"
                disabled={counts.length === 0 && !healthQuery.isSuccess}
              />
            </View>
          </>
        )}
      </ScrollView>

      <FilterSheet
        visible={filterSheetVisible}
        onClose={() => setFilterSheetVisible(false)}
        datePreset={datePreset}
        onSelectDatePreset={handleSelectDate}
        needsReviewOnly={needsReviewOnly}
        onToggleNeedsReview={setNeedsReviewOnly}
        needsReviewCount={grandTotal.needs_review_count}
        contacts={activeContacts}
        selectedContactId={selectedContactId}
        onSelectContactId={setSelectedContactId}
        availableSlipDates={availableSlipDates}
        selectedSlipDate={selectedSlipDate}
        onSelectSlipDate={setSelectedSlipDate}
        onResetAll={resetAllFilters}
      />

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
  isInAll,
  onPress
}: {
  item: IngestedItemWithMeta;
  baseUrl: string;
  isInAll: boolean;
  onPress: () => void;
}) {
  const remoteUrl = resolveImageUrl(baseUrl, item.image_url);

  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: "rgba(11, 93, 75, 0.08)" }}
      style={({ pressed }) => [styles.inAllItem, pressed && styles.ledgerRowPressed]}
    >
      {remoteUrl ? (
        <Image source={{ uri: remoteUrl }} style={styles.inAllThumb} resizeMode="cover" />
      ) : (
        <View style={styles.inAllThumbPlaceholder}>
          <MaterialCommunityIcons name="text-box-outline" size={22} color={colors.inkTertiary} />
        </View>
      )}
      <View style={styles.inAllItemBody}>
        <View style={styles.inAllSenderRow}>
          <Text style={styles.inAllItemSender}>
            {item.contact_display_name}
            {item.slip_ref ? ` · #${item.slip_ref}` : ""}
          </Text>
          <Text style={styles.searchCost}>{formatCost(item.cost)}</Text>
        </View>
        <Text style={styles.inAllItemText} numberOfLines={2}>
          {item.raw_text ?? item.text_content ?? "Handwritten slip"}
        </Text>
        <View style={styles.whereWrap}>
          {item.needs_review ? (
            <Chip compact style={styles.reviewChip} textStyle={styles.reviewChipText}>
              Needs Review
            </Chip>
          ) : null}
          {isInAll ? (
            <Chip compact style={styles.allMatchChip} textStyle={styles.allMatchChipText}>
              Present in All
            </Chip>
          ) : null}
          {item.categories.map((cat) => (
            <Chip key={cat} compact style={styles.whereChip} textStyle={styles.whereChipText}>
              {cat}
            </Chip>
          ))}
        </View>
      </View>
    </Pressable>
  );
}

function InAllItemRow({
  item,
  baseUrl,
  onPress
}: {
  item: IngestedItemWithMeta;
  baseUrl: string;
  onPress: () => void;
}) {
  const remoteUrl = resolveImageUrl(baseUrl, item.image_url);

  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: "rgba(11, 93, 75, 0.08)" }}
      style={({ pressed }) => [styles.inAllItem, pressed && styles.ledgerRowPressed]}
    >
      {remoteUrl ? (
        <Image source={{ uri: remoteUrl }} style={styles.inAllThumb} resizeMode="cover" />
      ) : (
        <View style={styles.inAllThumbPlaceholder}>
          <MaterialCommunityIcons name="text-box-outline" size={22} color={colors.inkTertiary} />
        </View>
      )}
      <View style={styles.inAllItemBody}>
        <View style={styles.inAllSenderRow}>
          <Text style={styles.inAllItemSender}>
            {item.contact_display_name}
            {item.slip_ref ? ` · #${item.slip_ref}` : ""}
          </Text>
          <Text style={styles.inAllTypeTag}>{formatItemTypeLabel(item.item_type)}</Text>
        </View>
        <Text style={styles.inAllItemText} numberOfLines={2}>
          {item.raw_text ?? item.text_content ?? "Handwritten slip"}
        </Text>
        <Text style={styles.inAllItemTime}>
          {item.slip_date ? `Slip ${formatSlipDateLabel(item.slip_date)} · ` : ""}
          {`${formatShortTimestamp(item.received_at)} · Total ${formatCost(item.cost)}`}
        </Text>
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
  pressedFade: {
    opacity: 0.8
  },
  heroCard: {
    marginHorizontal: spacing.md,
    marginTop: spacing.xs,
    padding: spacing.md + 4,
    borderRadius: radii.xl,
    backgroundColor: colors.accent
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm
  },
  heroReviewPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.amberSoft
  },
  heroReviewText: {
    ...typography.label,
    fontSize: 12,
    color: colors.amberOnSoft
  },
  heroMainRow: {
    marginTop: spacing.md,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: spacing.md
  },
  heroCostBlock: {
    flex: 1
  },
  heroLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: "600",
    letterSpacing: 0.9,
    color: "rgba(255, 255, 255, 0.78)"
  },
  heroCostValue: {
    fontSize: 38,
    lineHeight: 42,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    letterSpacing: -1,
    color: colors.onAccent,
    marginTop: 2
  },
  heroStatsRight: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.14)",
    borderRadius: radii.lg,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md - 2,
    gap: spacing.md - 2
  },
  heroStatItem: {
    alignItems: "center",
    minWidth: 42
  },
  heroStatValue: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    color: colors.onAccent
  },
  heroStatLabel: {
    fontSize: 11,
    lineHeight: 14,
    color: "rgba(255, 255, 255, 0.82)"
  },
  heroStatDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
    backgroundColor: "rgba(255, 255, 255, 0.28)"
  },
  searchWrap: {
    paddingHorizontal: spacing.md,
    marginTop: spacing.md
  },
  searchBar: {
    backgroundColor: colors.surfaceLow,
    borderRadius: radii.pill,
    minHeight: touchTargetMin + 2
  },
  searchInput: {
    fontSize: 15,
    color: colors.ink
  },
  controlsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    marginTop: spacing.sm + 4
  },
  segmented: {
    flex: 1
  },
  filterBtn: {
    borderRadius: radii.pill
  },
  filterBtnContent: {
    minHeight: 42
  },
  filterBtnLabel: {
    fontSize: 13,
    fontWeight: "600",
    marginHorizontal: 10
  },
  activeFiltersRow: {
    paddingHorizontal: spacing.md,
    marginTop: spacing.sm,
    gap: spacing.xs + 2,
    alignItems: "center"
  },
  activeFilterChip: {
    backgroundColor: colors.accentSoft
  },
  activeFilterChipAmber: {
    backgroundColor: colors.amberSoft
  },
  activeFilterText: {
    ...typography.label,
    fontSize: 12,
    color: colors.accentOnSoft
  },
  activeFilterTextAmber: {
    ...typography.label,
    fontSize: 12,
    color: colors.amberOnSoft
  },
  searchResultsSection: {
    paddingBottom: spacing.md
  },
  searchCost: {
    ...typography.label,
    fontVariant: ["tabular-nums"],
    color: colors.slate
  },
  whereWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
    marginTop: spacing.xs + 2
  },
  reviewChip: {
    backgroundColor: colors.amberSoft
  },
  reviewChipText: {
    fontSize: 10,
    fontWeight: "600",
    color: colors.amberOnSoft
  },
  allMatchChip: {
    backgroundColor: colors.accent
  },
  allMatchChipText: {
    fontSize: 10,
    fontWeight: "600",
    color: colors.onAccent
  },
  whereChip: {
    backgroundColor: colors.accentSoft
  },
  whereChipText: {
    fontSize: 10,
    fontWeight: "600",
    color: colors.accentOnSoft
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
    fontSize: 11,
    color: colors.inkTertiary
  },
  divider: {
    backgroundColor: colors.border
  },
  ledgerCard: {
    marginHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    overflow: "hidden"
  },
  ledgerRow: {
    minHeight: touchTargetMin + 20,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 6,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm + 4
  },
  ledgerRowPressed: {
    backgroundColor: colors.surfaceLow
  },
  catDot: {
    width: 10,
    height: 10,
    borderRadius: radii.pill
  },
  ledgerLabelCol: {
    flex: 1
  },
  ledgerTitleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6
  },
  ledgerName: {
    ...typography.rowTitle
  },
  ledgerNameMuted: {
    color: colors.inkSecondary
  },
  inlineReviewBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radii.xs,
    backgroundColor: colors.amberSoft
  },
  inlineReviewText: {
    ...typography.label,
    fontSize: 10,
    color: colors.amberOnSoft
  },
  ledgerDesc: {
    ...typography.bodySmall,
    fontSize: 12,
    marginTop: 2
  },
  ledgerNumbers: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12
  },
  entryCountText: {
    minWidth: 32,
    textAlign: "right",
    fontSize: 17,
    lineHeight: 22,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    color: colors.ink
  },
  costText: {
    minWidth: 56,
    textAlign: "right",
    fontSize: 17,
    lineHeight: 22,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    color: colors.slate
  },
  zeroNumber: {
    color: colors.inkTertiary,
    fontWeight: "500"
  },
  chevronSpacer: {
    width: 18
  },
  grandTotalRow: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    backgroundColor: colors.accentSoft,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm
  },
  grandTotalLabel: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: "700",
    color: colors.accentOnSoft
  },
  grandTotalSub: {
    fontSize: 11,
    lineHeight: 15,
    color: colors.accentOnSoft,
    opacity: 0.78,
    marginTop: 2
  },
  grandTotalNumber: {
    minWidth: 32,
    textAlign: "right",
    fontSize: 19,
    lineHeight: 24,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    color: colors.ink
  },
  grandTotalCost: {
    minWidth: 56,
    textAlign: "right",
    fontSize: 19,
    lineHeight: 24,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    color: colors.accentOnSoft
  },
  inAllCard: {
    marginHorizontal: spacing.md,
    marginTop: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    overflow: "hidden"
  },
  inAllHeader: {
    minHeight: touchTargetMin + 20,
    padding: spacing.md,
    backgroundColor: colors.slateSoft,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm
  },
  inAllPressed: {
    backgroundColor: "#CAE0EC"
  },
  inAllTextCol: {
    flex: 1
  },
  inAllTitle: {
    ...typography.rowTitle,
    fontSize: 16,
    color: colors.slate
  },
  inAllHint: {
    ...typography.bodySmall,
    fontSize: 12,
    color: colors.inkSecondary,
    marginTop: 2
  },
  inAllRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  inAllBadge: {
    minWidth: 38,
    height: 32,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radii.pill,
    backgroundColor: colors.slate,
    alignItems: "center",
    justifyContent: "center"
  },
  inAllCount: {
    fontSize: 15,
    lineHeight: 19,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    color: colors.onAccent
  },
  inAllList: {
    backgroundColor: colors.surface
  },
  inAllEmpty: {
    ...typography.bodySmall,
    padding: spacing.md
  },
  inAllItem: {
    flexDirection: "row",
    padding: spacing.md,
    gap: spacing.sm + 4
  },
  inAllThumb: {
    width: 64,
    height: 64,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceSubtle
  },
  inAllThumbPlaceholder: {
    width: 64,
    height: 64,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceLow,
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
    color: colors.ink,
    flex: 1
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
  photoGrid: {
    marginHorizontal: spacing.md,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 3,
    borderRadius: radii.lg,
    overflow: "hidden"
  },
  photoTile: {
    width: "32.6%",
    aspectRatio: 1,
    backgroundColor: colors.surfaceLow,
    position: "relative"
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
    borderRadius: radii.xs,
    backgroundColor: colors.accent
  },
  photoReviewBadge: {
    position: "absolute",
    top: 6,
    right: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.xs,
    backgroundColor: colors.amber
  },
  photoBadgeText: {
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 0.5,
    color: colors.onAccent
  },
  copyBlock: {
    marginHorizontal: spacing.md,
    marginTop: spacing.lg
  }
});
