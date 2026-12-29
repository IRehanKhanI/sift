import React from "react";
import { StyleSheet, View } from "react-native";
import { Switch, Text } from "react-native-paper";
import { colors, radii, spacing, typography } from "../theme/tokens";
import type { AllowedContact, DateRangePreset } from "../types";
import { formatSlipDateLabel } from "../utils/format";
import { FilterChip } from "./FilterChip";
import { ModalSheet } from "./ModalSheet";
import { PrimaryButton } from "./PrimaryButton";

interface FilterSheetProps {
  visible: boolean;
  onClose: () => void;
  datePreset: DateRangePreset;
  onSelectDatePreset: (preset: DateRangePreset) => void;
  needsReviewOnly: boolean;
  onToggleNeedsReview: (value: boolean) => void;
  needsReviewCount: number;
  contacts: AllowedContact[];
  selectedContactId: number | null;
  onSelectContactId: (id: number | null) => void;
  availableSlipDates: string[];
  selectedSlipDate: string | null;
  onSelectSlipDate: (date: string | null) => void;
  onResetAll: () => void;
}

const DATE_OPTIONS: Array<{ value: DateRangePreset; label: string }> = [
  { value: "today", label: "Today" },
  { value: "week", label: "This Week" },
  { value: "all", label: "All Time" }
];

export function FilterSheet({
  visible,
  onClose,
  datePreset,
  onSelectDatePreset,
  needsReviewOnly,
  onToggleNeedsReview,
  needsReviewCount,
  contacts,
  selectedContactId,
  onSelectContactId,
  availableSlipDates,
  selectedSlipDate,
  onSelectSlipDate,
  onResetAll
}: FilterSheetProps) {
  return (
    <ModalSheet visible={visible} title="Filter Tally" onClose={onClose}>
      <Text style={styles.groupLabel}>RECEIVED DATE</Text>
      <View style={styles.chipWrap}>
        {DATE_OPTIONS.map((option) => (
          <FilterChip
            key={option.value}
            label={option.label}
            selected={datePreset === option.value}
            onPress={() => onSelectDatePreset(option.value)}
          />
        ))}
      </View>

      <View style={styles.toggleRow}>
        <View style={styles.toggleText}>
          <Text style={styles.toggleTitle}>Needs Review Only</Text>
          <Text style={styles.toggleSub}>
            {needsReviewCount > 0
              ? `${needsReviewCount} flagged entries in current view`
              : "Show unclear shorthand & subtotal mismatches"}
          </Text>
        </View>
        <Switch
          value={needsReviewOnly}
          onValueChange={onToggleNeedsReview}
          color={colors.amber}
          accessibilityLabel="Show needs review entries only"
        />
      </View>

      {availableSlipDates.length > 0 ? (
        <>
          <Text style={[styles.groupLabel, styles.groupSpacing]}>SLIP DATE (DOUBLE UNDERLINE)</Text>
          <View style={styles.chipWrap}>
            <FilterChip
              label="All slip dates"
              selected={selectedSlipDate === null}
              onPress={() => onSelectSlipDate(null)}
            />
            {availableSlipDates.map((dateStr) => (
              <FilterChip
                key={dateStr}
                label={formatSlipDateLabel(dateStr)}
                selected={selectedSlipDate === dateStr}
                onPress={() => onSelectSlipDate(dateStr)}
              />
            ))}
          </View>
        </>
      ) : null}

      {contacts.length > 0 ? (
        <>
          <Text style={[styles.groupLabel, styles.groupSpacing]}>WHITELISTED CONTACT</Text>
          <View style={styles.chipWrap}>
            <FilterChip
              label="All contacts"
              selected={selectedContactId === null}
              onPress={() => onSelectContactId(null)}
            />
            {contacts.map((contact) => (
              <FilterChip
                key={contact.id}
                label={contact.display_name}
                selected={selectedContactId === contact.id}
                onPress={() => onSelectContactId(contact.id)}
              />
            ))}
          </View>
        </>
      ) : null}

      <View style={styles.footerActions}>
        <View style={styles.flex}>
          <PrimaryButton
            label="Reset"
            onPress={() => {
              onResetAll();
              onClose();
            }}
            variant="secondary"
          />
        </View>
        <View style={styles.flex}>
          <PrimaryButton label="Done" onPress={onClose} variant="primary" />
        </View>
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1
  },
  groupLabel: {
    ...typography.sectionTitle,
    fontSize: 11,
    marginBottom: spacing.sm
  },
  groupSpacing: {
    marginTop: spacing.lg
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  toggleRow: {
    marginTop: spacing.lg,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.amberSoft,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md
  },
  toggleText: {
    flex: 1
  },
  toggleTitle: {
    ...typography.rowTitle,
    fontSize: 15,
    color: colors.amberOnSoft
  },
  toggleSub: {
    ...typography.bodySmall,
    fontSize: 12,
    color: colors.amberOnSoft,
    marginTop: 2
  },
  footerActions: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.xl
  }
});
