import React, { useState } from "react";
import {
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View
} from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { siftApi } from "../api/client";
import { EmptyState } from "../components/EmptyState";
import { ErrorBanner } from "../components/ErrorBanner";
import { LoadingRows } from "../components/LoadingRows";
import { ModalSheet } from "../components/ModalSheet";
import { PrimaryButton } from "../components/PrimaryButton";
import { ScreenHeader } from "../components/ScreenHeader";
import { DEMO_CATEGORIES } from "../data/staticDemoData";
import { useSiftStore } from "../store/useSiftStore";
import { colors, radii, spacing, touchTargetMin, typography } from "../theme/tokens";
import type { Category } from "../types";

export function CategoriesScreen() {
  const backendUrl = useSiftStore((s) => s.backendUrl);
  const staticMode = useSiftStore((s) => s.staticMode);
  const queryClient = useQueryClient();

  const [sheetVisible, setSheetVisible] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ["categories", backendUrl],
    queryFn: () => siftApi.listCategories(backendUrl),
    enabled: !staticMode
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
      `Removing "${category.name}" also removes its count mappings.`,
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

  const renderCategory = ({ item }: { item: Category }) => (
    <Pressable
      onPress={() => openEdit(item)}
      android_ripple={{ color: "rgba(23, 24, 26, 0.06)" }}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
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
        trackColor={{ false: colors.borderStrong, true: colors.accent }}
        thumbColor={colors.surface}
        accessibilityLabel={`Toggle ${item.name} active state`}
      />
    </Pressable>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScreenHeader
        title="Categories"
        subtitle="Auto-created and reused by AI as messages arrive"
        rightSlot={<PrimaryButton label="Add" onPress={openCreate} variant="primary" />}
      />

      {!staticMode && categoriesQuery.isError ? (
        <ErrorBanner
          title="Could not load categories"
          message={`Unable to reach ${backendUrl}.`}
          onRetry={() => void categoriesQuery.refetch()}
        />
      ) : null}

      {!staticMode && categoriesQuery.isLoading ? (
        <View style={styles.loadingWrap}>
          <LoadingRows count={4} />
        </View>
      ) : (
        <FlatList
          data={staticMode ? DEMO_CATEGORIES : categoriesQuery.data?.categories ?? []}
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
              message="Categories are created automatically by AI when the first message or image arrives, and reused on future items."
              actionLabel="Add manually"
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
        <Text style={styles.fieldLabel}>Category Name</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          style={styles.input}
          placeholder="Receipts & Invoices"
          placeholderTextColor={colors.inkTertiary}
        />

        <Text style={styles.fieldLabel}>Classification Description</Text>
        <TextInput
          value={description}
          onChangeText={setDescription}
          style={[styles.input, styles.multiline]}
          placeholder="Describe what belongs in this category."
          placeholderTextColor={colors.inkTertiary}
          multiline
          textAlignVertical="top"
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
  row: {
    minHeight: touchTargetMin + 24,
    marginHorizontal: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md
  },
  rowPressed: {
    backgroundColor: colors.surfacePressed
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
  fieldLabel: {
    ...typography.label,
    marginTop: spacing.md,
    marginBottom: spacing.xs + 2,
    color: colors.ink
  },
  input: {
    minHeight: touchTargetMin,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.canvas,
    color: colors.ink,
    fontSize: 15
  },
  multiline: {
    minHeight: 96,
    paddingVertical: spacing.sm + 4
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
