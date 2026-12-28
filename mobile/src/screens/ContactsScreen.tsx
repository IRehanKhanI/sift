import React, { useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View
} from "react-native";
import * as Contacts from "expo-contacts/legacy";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { siftApi } from "../api/client";
import { EmptyState } from "../components/EmptyState";
import { ErrorBanner } from "../components/ErrorBanner";
import { LoadingRows } from "../components/LoadingRows";
import { ModalSheet } from "../components/ModalSheet";
import { PrimaryButton } from "../components/PrimaryButton";
import { ScreenHeader } from "../components/ScreenHeader";
import { DEMO_CONTACTS } from "../data/staticDemoData";
import { useSiftStore } from "../store/useSiftStore";
import { colors, radii, spacing, touchTargetMin, typography } from "../theme/tokens";
import type { AllowedContact } from "../types";

interface PickableNumber {
  key: string;
  name: string;
  number: string;
  label: string;
}

export function ContactsScreen() {
  const backendUrl = useSiftStore((s) => s.backendUrl);
  const staticMode = useSiftStore((s) => s.staticMode);
  const queryClient = useQueryClient();

  const [sheetVisible, setSheetVisible] = useState(false);
  const [editing, setEditing] = useState<AllowedContact | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");
  const [deviceNumbers, setDeviceNumbers] = useState<PickableNumber[]>([]);

  const contactsQuery = useQuery({
    queryKey: ["contacts", backendUrl],
    queryFn: () => siftApi.listContacts(backendUrl),
    enabled: !staticMode
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["contacts", backendUrl] });
    void queryClient.invalidateQueries({ queryKey: ["report-counts", backendUrl] });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        display_name: displayName.trim(),
        phone_number: phoneNumber.trim()
      };
      if (editing) {
        return siftApi.updateContact(backendUrl, editing.id, payload);
      }
      return siftApi.createContact(backendUrl, { ...payload, is_active: true });
    },
    onSuccess: () => {
      setSheetVisible(false);
      invalidate();
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : "Could not save contact.");
    }
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: number; isActive: boolean }) =>
      siftApi.updateContact(backendUrl, id, { is_active: isActive }),
    onSuccess: invalidate
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => siftApi.deleteContact(backendUrl, id),
    onSuccess: () => {
      setSheetVisible(false);
      invalidate();
    }
  });

  const openCreate = () => {
    setEditing(null);
    setDisplayName("");
    setPhoneNumber("");
    setFormError(null);
    setSheetVisible(true);
  };

  const openEdit = (contact: AllowedContact) => {
    setEditing(contact);
    setDisplayName(contact.display_name);
    setPhoneNumber(contact.phone_number ?? "");
    setFormError(null);
    setSheetVisible(true);
  };

  const openDevicePicker = async () => {
    const reopenSheet = sheetVisible;
    setPickerLoading(true);
    try {
      const { status, canAskAgain } = await Contacts.requestPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Contacts permission needed",
          canAskAgain
            ? "Allow contacts access to pick a phone number directly, or enter the number manually."
            : "Contacts permission was denied. Enable it for Expo Go in Android Settings, or enter the number manually."
        );
        return;
      }

      const result = await Contacts.getContactsAsync({
        fields: [Contacts.Fields.PhoneNumbers]
      });

      const flattened: PickableNumber[] = [];
      for (const person of result.data) {
        const name = person.name?.trim();
        if (!name || !person.phoneNumbers) continue;
        person.phoneNumbers.forEach((phone, idx) => {
          const raw = phone.number?.trim() || phone.digits?.trim();
          if (!raw) return;
          flattened.push({
            key: `${person.id ?? name}-${idx}-${raw}`,
            name,
            number: raw,
            label: phone.label ?? "phone"
          });
        });
      }

      flattened.sort((a, b) => a.name.localeCompare(b.name));
      setDeviceNumbers(flattened);
      setPickerQuery("");
      if (reopenSheet) {
        setSheetVisible(false);
        setTimeout(() => setPickerVisible(true), 180);
      } else {
        setPickerVisible(true);
      }
    } catch (error) {
      Alert.alert(
        "Could not load contacts",
        error instanceof Error
          ? error.message
          : "Unable to read phone contacts. Enter the number manually or reload Expo Go."
      );
    } finally {
      setPickerLoading(false);
    }
  };

  const handleSelectDeviceNumber = (entry: PickableNumber) => {
    setDisplayName(entry.name);
    setPhoneNumber(entry.number);
    setFormError(null);
    setPickerVisible(false);
    setEditing(null);
    setTimeout(() => setSheetVisible(true), 180);
  };

  const filteredDeviceNumbers = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) {
      return deviceNumbers;
    }
    return deviceNumbers.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.number.replace(/[^\d+]/g, "").includes(q.replace(/[^\d+]/g, ""))
    );
  }, [deviceNumbers, pickerQuery]);

  const handleSubmit = () => {
    if (!displayName.trim()) {
      setFormError("Display name is required.");
      return;
    }
    if (phoneNumber.replace(/[^\d]/g, "").length < 5) {
      setFormError("Enter a valid phone number with country code (e.g., +919876543210).");
      return;
    }
    setFormError(null);
    saveMutation.mutate();
  };

  const confirmDelete = (contact: AllowedContact) => {
    Alert.alert(
      "Remove contact?",
      `Webhook messages from ${contact.display_name} will be ignored.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => deleteMutation.mutate(contact.id)
        }
      ]
    );
  };

  const renderContact = ({ item }: { item: AllowedContact }) => (
    <Pressable
      onPress={() => openEdit(item)}
      android_ripple={{ color: "rgba(23, 24, 26, 0.06)" }}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <View style={styles.rowBody}>
        <Text style={[styles.rowTitle, !item.is_active && styles.rowTitleMuted]}>
          {item.display_name}
        </Text>
        <Text style={styles.rowMono}>
          {item.phone_number ? `+${item.phone_number}` : "No phone number"}
        </Text>
      </View>
      <Switch
        value={item.is_active}
        onValueChange={(value) => toggleMutation.mutate({ id: item.id, isActive: value })}
        trackColor={{ false: colors.borderStrong, true: colors.accent }}
        thumbColor={colors.surface}
        accessibilityLabel={`Allow webhook messages from ${item.display_name}`}
      />
    </Pressable>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScreenHeader
        title="Contacts"
        subtitle="Whitelist sender numbers from your phone or manually"
        rightSlot={<PrimaryButton label="Add" onPress={openCreate} variant="primary" />}
      />

      <View style={styles.quickPickRow}>
        <PrimaryButton
          label={pickerLoading ? "Loading Contacts..." : "Pick from Phone Contacts"}
          onPress={() => void openDevicePicker()}
          variant="secondary"
          disabled={pickerLoading}
        />
      </View>

      {!staticMode && contactsQuery.isError ? (
        <ErrorBanner
          title="Could not load contacts"
          message={`Unable to reach ${backendUrl}.`}
          onRetry={() => void contactsQuery.refetch()}
        />
      ) : null}

      {!staticMode && contactsQuery.isLoading ? (
        <View style={styles.loadingWrap}>
          <LoadingRows count={3} />
        </View>
      ) : (
        <FlatList
          data={staticMode ? DEMO_CONTACTS : contactsQuery.data?.contacts ?? []}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderContact}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={contactsQuery.isRefetching}
              onRefresh={() => void contactsQuery.refetch()}
              colors={[colors.accent]}
              tintColor={colors.accent}
            />
          }
          ListEmptyComponent={
            <EmptyState
              title="No whitelisted contacts"
              message="Pick a contact directly from your phone or type a number with country code (like +919876543210)."
              actionLabel="Pick from Contacts"
              onAction={() => void openDevicePicker()}
            />
          }
        />
      )}

      <ModalSheet
        visible={sheetVisible}
        title={editing ? "Edit contact" : "Add contact"}
        onClose={() => setSheetVisible(false)}
      >
        <PrimaryButton
          label={pickerLoading ? "Loading Contacts..." : "Pick from Phone Contacts"}
          onPress={() => void openDevicePicker()}
          variant="secondary"
          disabled={pickerLoading}
        />

        <Text style={styles.fieldLabel}>Display Name</Text>
        <TextInput
          value={displayName}
          onChangeText={setDisplayName}
          style={styles.input}
          placeholder="Supplier Desk"
          placeholderTextColor={colors.inkTertiary}
          autoCapitalize="words"
        />

        <Text style={styles.fieldLabel}>Phone Number (with country code)</Text>
        <TextInput
          value={phoneNumber}
          onChangeText={setPhoneNumber}
          style={[styles.input, styles.monoInput]}
          placeholder="+91 98765 43210"
          placeholderTextColor={colors.inkTertiary}
          keyboardType="phone-pad"
        />
        <Text style={styles.helperText}>
          Matched against WhatsApp Cloud API sender ID after stripping +, spaces, and dashes.
        </Text>

        {formError ? <Text style={styles.formError}>{formError}</Text> : null}

        <View style={styles.sheetActions}>
          <PrimaryButton
            label={editing ? "Save Changes" : "Save Contact"}
            onPress={handleSubmit}
            loading={saveMutation.isPending}
          />
          {editing ? (
            <PrimaryButton
              label="Delete Contact"
              onPress={() => confirmDelete(editing)}
              variant="danger"
              loading={deleteMutation.isPending}
            />
          ) : null}
        </View>
      </ModalSheet>

      <Modal
        visible={pickerVisible}
        animationType="slide"
        onRequestClose={() => setPickerVisible(false)}
      >
        <SafeAreaView style={styles.pickerSafe} edges={["top", "bottom"]}>
          <View style={styles.pickerHeader}>
            <Text style={styles.pickerTitle}>Select Contact</Text>
            <Pressable
              onPress={() => setPickerVisible(false)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.pickerClose, pressed && styles.pickerClosePressed]}
            >
              <Text style={styles.pickerCloseText}>Cancel</Text>
            </Pressable>
          </View>

          <View style={styles.pickerSearchWrap}>
            <TextInput
              value={pickerQuery}
              onChangeText={setPickerQuery}
              style={styles.input}
              placeholder="Search name or number"
              placeholderTextColor={colors.inkTertiary}
              autoCorrect={false}
              clearButtonMode="while-editing"
            />
          </View>

          <FlatList
            data={filteredDeviceNumbers}
            keyExtractor={(item) => item.key}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.pickerList}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => handleSelectDeviceNumber(item)}
                android_ripple={{ color: "rgba(15, 92, 77, 0.1)" }}
                style={({ pressed }) => [styles.pickerRow, pressed && styles.rowPressed]}
              >
                <View style={styles.rowBody}>
                  <Text style={styles.rowTitle}>{item.name}</Text>
                  <Text style={styles.rowMono}>{item.number}</Text>
                </View>
                <Text style={styles.pickerLabelTag}>{item.label}</Text>
              </Pressable>
            )}
            ListEmptyComponent={
              <EmptyState
                title="No matching contacts"
                message="Try another search term or close to enter the number manually."
              />
            }
          />
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.canvas
  },
  quickPickRow: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm
  },
  loadingWrap: {
    marginTop: spacing.md
  },
  listContent: {
    paddingVertical: spacing.sm,
    gap: spacing.sm
  },
  row: {
    minHeight: touchTargetMin + 20,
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
  rowMono: {
    ...typography.mono,
    marginTop: 4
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
  monoInput: {
    fontFamily: "monospace"
  },
  helperText: {
    ...typography.bodySmall,
    marginTop: spacing.xs + 2
  },
  formError: {
    ...typography.bodySmall,
    color: colors.danger,
    marginTop: spacing.sm
  },
  sheetActions: {
    marginTop: spacing.lg,
    gap: spacing.sm
  },
  pickerSafe: {
    flex: 1,
    backgroundColor: colors.canvas
  },
  pickerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface
  },
  pickerTitle: {
    ...typography.rowTitle,
    fontSize: 18
  },
  pickerClose: {
    minHeight: touchTargetMin,
    paddingHorizontal: spacing.sm,
    justifyContent: "center"
  },
  pickerClosePressed: {
    opacity: 0.6
  },
  pickerCloseText: {
    ...typography.label,
    fontSize: 14,
    color: colors.accent
  },
  pickerSearchWrap: {
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border
  },
  pickerList: {
    paddingVertical: spacing.sm
  },
  pickerRow: {
    minHeight: touchTargetMin + 16,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm
  },
  pickerLabelTag: {
    ...typography.label,
    fontSize: 11,
    color: colors.inkTertiary
  }
});
