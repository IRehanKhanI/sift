import React, { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Surface, Text, TextInput } from "react-native-paper";
import { siftApi } from "../api/client";
import { useSiftStore } from "../store/useSiftStore";
import { colors, radii, spacing, typography } from "../theme/tokens";
import type { SlipEntryRecord } from "../types";
import { formatCost, formatSlipDateLabel } from "../utils/format";
import { FilterChip } from "./FilterChip";
import { ModalSheet } from "./ModalSheet";
import { PrimaryButton } from "./PrimaryButton";

interface EntryEditorFormProps {
  entry: SlipEntryRecord;
  baseUrl: string;
  onSaved: (updated: SlipEntryRecord) => void;
  onCancel?: () => void;
}

export function EntryEditorForm({
  entry,
  baseUrl,
  onSaved,
  onCancel
}: EntryEditorFormProps) {
  const queryClient = useQueryClient();
  const [rawText, setRawText] = useState(entry.raw_text);
  const [costInput, setCostInput] = useState(String(entry.cost));
  const [categoryId, setCategoryId] = useState(entry.category_id);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setRawText(entry.raw_text);
    setCostInput(String(entry.cost));
    setCategoryId(entry.category_id);
    setFormError(null);
  }, [entry.id, entry.raw_text, entry.cost, entry.category_id]);

  const categoriesQuery = useQuery({
    queryKey: ["categories", baseUrl],
    queryFn: () => siftApi.listCategories(baseUrl)
  });

  const activeCategories = (categoriesQuery.data?.categories ?? []).filter((cat) => cat.is_active);

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["report-counts"] });
    void queryClient.invalidateQueries({ queryKey: ["report-in-all"] });
    void queryClient.invalidateQueries({ queryKey: ["report-all-items"] });
    void queryClient.invalidateQueries({ queryKey: ["report-search"] });
    void queryClient.invalidateQueries({ queryKey: ["category-items"] });
    void queryClient.invalidateQueries({ queryKey: ["health"] });
  };

  const saveMutation = useMutation({
    mutationFn: (needsReview: boolean) => {
      const cleanedText = rawText.trim();
      const parsedCost = Number.parseFloat(costInput.trim());
      return siftApi.updateSlipEntry(baseUrl, entry.id, {
        raw_text: cleanedText,
        category_id: categoryId,
        cost: parsedCost,
        needs_review: needsReview
      });
    },
    onSuccess: (response) => {
      invalidateAll();
      onSaved(response.entry);
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : "Could not update entry.");
    }
  });

  const submit = (needsReview: boolean) => {
    if (!rawText.trim()) {
      setFormError("Entry text cannot be empty.");
      return;
    }
    const parsedCost = Number.parseFloat(costInput.trim());
    if (!Number.isFinite(parsedCost) || parsedCost < 0) {
      setFormError("Enter a valid non-negative cost.");
      return;
    }
    setFormError(null);
    saveMutation.mutate(needsReview);
  };

  return (
    <View style={styles.formWrap}>
      {(entry.slip_ref || entry.slip_date || entry.slip_printed_or_circled_total !== null) ? (
        <Surface elevation={0} style={styles.contextBox}>
          <Text style={styles.contextText}>
            {[
              entry.slip_ref ? `Slip #${entry.slip_ref}` : null,
              entry.slip_date ? formatSlipDateLabel(entry.slip_date) : null,
              entry.slip_printed_or_circled_total !== null
                ? `Circled total: ${formatCost(entry.slip_printed_or_circled_total)}`
                : null
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </Surface>
      ) : null}

      <TextInput
        mode="outlined"
        label="Handwritten Entry Text"
        value={rawText}
        onChangeText={setRawText}
        style={styles.input}
        outlineColor={colors.borderStrong}
        activeOutlineColor={colors.accent}
      />

      <TextInput
        mode="outlined"
        label="Cost"
        value={costInput}
        onChangeText={setCostInput}
        keyboardType="decimal-pad"
        style={styles.input}
        outlineColor={colors.borderStrong}
        activeOutlineColor={colors.accent}
      />

      <Text style={styles.categoryLabel}>CATEGORY</Text>
      <View style={styles.chipWrap}>
        {activeCategories.map((cat) => (
          <FilterChip
            key={cat.id}
            label={cat.name}
            selected={categoryId === cat.id}
            onPress={() => setCategoryId(cat.id)}
            tone={cat.name.toLowerCase() === "unclear / needs review" ? "amber" : "default"}
          />
        ))}
      </View>

      {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

      <View style={styles.actions}>
        <PrimaryButton
          label={entry.needs_review ? "Save & Mark Resolved" : "Save Changes"}
          icon="check-circle-outline"
          onPress={() => submit(false)}
          loading={saveMutation.isPending}
        />
        {!entry.needs_review ? (
          <PrimaryButton
            label="Flag for Review"
            icon="alert-circle-outline"
            onPress={() => submit(true)}
            variant="secondary"
            disabled={saveMutation.isPending}
          />
        ) : null}
        {onCancel ? (
          <PrimaryButton
            label="Cancel"
            onPress={onCancel}
            variant="secondary"
            disabled={saveMutation.isPending}
          />
        ) : null}
      </View>
    </View>
  );
}

interface EntryEditorSheetProps {
  entry: SlipEntryRecord | null;
  onClose: () => void;
  onSaved?: (updated: SlipEntryRecord) => void;
}

export function EntryEditorSheet({ entry, onClose, onSaved }: EntryEditorSheetProps) {
  const backendUrl = useSiftStore((s) => s.backendUrl);

  return (
    <ModalSheet
      visible={Boolean(entry)}
      title={entry?.needs_review ? "Fix & Resolve Entry" : "Edit Entry"}
      onClose={onClose}
    >
      {entry ? (
        <EntryEditorForm
          entry={entry}
          baseUrl={backendUrl}
          onSaved={(updated) => {
            onSaved?.(updated);
            onClose();
          }}
        />
      ) : null}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  formWrap: {
    gap: spacing.xs
  },
  contextBox: {
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.amberSoft,
    marginBottom: spacing.xs
  },
  contextText: {
    ...typography.label,
    fontSize: 12,
    color: colors.amberOnSoft
  },
  input: {
    backgroundColor: colors.surface,
    marginTop: spacing.xs + 2
  },
  categoryLabel: {
    ...typography.sectionTitle,
    fontSize: 11,
    marginTop: spacing.md,
    marginBottom: spacing.xs
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  errorText: {
    ...typography.bodySmall,
    color: colors.danger,
    marginTop: spacing.sm
  },
  actions: {
    marginTop: spacing.lg,
    gap: spacing.sm
  }
});
