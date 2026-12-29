import React, { useState } from "react";
import { Alert, FlatList, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Surface, Switch, Text, TextInput } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { siftApi } from "../api/client";
import { EmptyState } from "../components/EmptyState";
import { ErrorBanner } from "../components/ErrorBanner";
import { LoadingRows } from "../components/LoadingRows";
import { ModalSheet } from "../components/ModalSheet";
import { PrimaryButton } from "../components/PrimaryButton";
import { ScreenHeader } from "../components/ScreenHeader";
import { useSiftStore } from "../store/useSiftStore";
import {
  colors,
  getCategoryAccentColor,
  radii,
  spacing,
  touchTargetMin,
  typography
} from "../theme/tokens";
import type { Category } from "../types";

export function CategoriesScreen() {
  const backendUrl = useSiftStore((s) => s.backendUrl);
  const queryClient = useQueryClient();

  const [sheetVisible, setSheetVisible] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ["categories", backendUrl],
    queryFn: () => siftApi.listCategories(backendUrl)
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["categories", backendUrl] });
    void queryClient.invalidateQueries({ queryKey: ["report-counts", backendUrl] });
    void queryClient.invalidateQueries({ queryKey: ["report-in-all", backendUrl] });
    void queryClient.invalidateQueries({ queryKey: ["health", backendUrl] });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: name.trim(),
        description: description.trim()
      };
      if (editing) {
        return siftApi.updateCategory(backendUrl, editing.id, payload);
      }
      return siftApi.createCategory(backendUrl, { ...payload, is_active: true });
    },
    onSuccess: () => {
      setSheetVisible(false);
      invalidate();
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : "Could not save category.");
    }
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: number; isActive: boolean }) =>
      siftApi.updateCategory(backendUrl, id, { is_active: isActive }),
    onSuccess: invalidate
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => siftApi.deleteCategory(backendUrl, id),
    onSuccess: () => {
      setSheetVisible(false);
      invalidate();
    }
  });

  const openCreate = () => {
    setEditing(null);
    setName("");
    setDescription("");
    setFormError(null);
    setSheetVisible(true);
  };

  const openEdit = (category: Category) => {
    setEditing(category);
    setName(category.name);
    setDescription(category.description);
    setFormError(null);
    setSheetVisible(true);
  };

  const handleSubmit = () => {
    if (!name.trim()) {
      setFormError("Category name is required.");
      return;
    }
    setFormError(null);
    saveMutation.mutate();
  };

  const confirmDelete = (category: Category) => {
    Alert.alert(
      "Delete category?",
      `Removing "${category.name}" also removes its tally mappings.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => deleteMutation.mutate(category.id)
        }
      ]
    );
  };

  const displayedCategories = categoriesQuery.data?.categories ?? [];

  const renderCategory = ({ item }: { item: Category }) => {
    const dotColor = getCategoryAccentColor(item.name);
    return (
      <Surface elevation={1} style={styles.cardSurface}>
        <Pressable
          onPress={() => openEdit(item)}
          android_ripple={{ color: "rgba(11, 93, 75, 0.08)" }}
          style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
        >
          <View
            style={[
              styles.dotBadge,
              { backgroundColor: item.is_active ? dotColor : colors.borderStrong }
            ]}
          />
          <View style={styles.rowBody}>
            <Text style={[styles.rowTitle, !item.is_active && styles.rowTitleMuted]}>
              {item.name}
            </Text>
            <Text style={styles.rowSub} numberOfLines={2}>
              {item.description || "No description provided."}
            </Text>
          </View>
          <Switch
            value={item.is_active}
            onValueChange={(value) => toggleMutation.mutate({ id: item.id, isActive: value })}
            color={colors.accent}
            accessibilityLabel={`Toggle ${item.name} active state`}
          />
        </Pressable>
      </Surface>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScreenHeader
        title="Categories"
        subtitle="Guides Gemini handwritten slip parsing"
        rightSlot={<PrimaryButton label="Add" icon="plus" onPress={openCreate} variant="tonal" />}
      />

      {categoriesQuery.isError ? (
        <ErrorBanner
          title="Could not load categories"
          message={`Unable to reach ${backendUrl}.`}
          onRetry={() => void categoriesQuery.refetch()}
        />
      ) : null}

      {categoriesQuery.isLoading ? (
        <View style={styles.loadingWrap}>
          <LoadingRows count={4} />
        </View>
      ) : (
        <FlatList
          data={displayedCategories}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderCategory}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={categoriesQuery.isRefetching}
              onRefresh={() => void categoriesQuery.refetch()}
              colors={[colors.accent]}
              tintColor={colors.accent}
            />
          }
          ListEmptyComponent={
            <EmptyState
              title="No categories yet"
              message="Add categories with descriptions so Gemini can classify every slip entry."
              actionLabel="Add Category"
              onAction={openCreate}
            />
          }
        />
      )}

      <ModalSheet
        visible={sheetVisible}
        title={editing ? "Edit category" : "New category"}
        onClose={() => setSheetVisible(false)}
      >
        <TextInput
          mode="outlined"
          label="Category Name"
          value={name}
          onChangeText={setName}
          style={styles.paperInput}
          placeholder="Single Digit"
          outlineColor={colors.borderStrong}
          activeOutlineColor={colors.accent}
        />

        <TextInput
          mode="outlined"
          label="Classification Description"
          value={description}
          onChangeText={setDescription}
          style={[styles.paperInput, styles.multiline]}
          placeholder="Describe examples that belong in this category."
          multiline
          numberOfLines={3}
          outlineColor={colors.borderStrong}
          activeOutlineColor={colors.accent}
        />

        {formError ? <Text style={styles.formError}>{formError}</Text> : null}

        <View style={styles.sheetActions}>
          <PrimaryButton
            label={editing ? "Save Changes" : "Create Category"}
            onPress={handleSubmit}
            loading={saveMutation.isPending}
          />
          {editing ? (
            <PrimaryButton
              label="Delete Category"
              onPress={() => confirmDelete(editing)}
              variant="danger"
              loading={deleteMutation.isPending}
            />
          ) : null}
        </View>
      </ModalSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.canvas
  },
  loadingWrap: {
    marginTop: spacing.md
  },
  listContent: {
    paddingVertical: spacing.sm,
    gap: spacing.sm
  },
  cardSurface: {
    marginHorizontal: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    overflow: "hidden"
  },
  row: {
    minHeight: touchTargetMin + 24,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm + 4
  },
  rowPressed: {
    backgroundColor: colors.surfaceLow
  },
  dotBadge: {
    width: 12,
    height: 12,
    borderRadius: radii.pill
  },
  rowBody: {
    flex: 1
  },
  rowTitle: {
    ...typography.rowTitle
  },
  rowTitleMuted: {
    color: colors.inkTertiary
  },
  rowSub: {
    ...typography.bodySmall,
    marginTop: 2
  },
  paperInput: {
    marginTop: spacing.md,
    backgroundColor: colors.surface
  },
  multiline: {
    minHeight: 96
  },
  formError: {
    ...typography.bodySmall,
    color: colors.danger,
    marginTop: spacing.sm
  },
  sheetActions: {
    marginTop: spacing.lg,
    gap: spacing.sm
  }
});
