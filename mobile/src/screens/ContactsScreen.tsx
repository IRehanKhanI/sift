import React, { useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  View
} from "react-native";
import * as Contacts from "expo-contacts/legacy";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Avatar,
  Button,
  Checkbox,
  Divider,
  Searchbar,
  Surface,
  Switch,
  Text,
  TextInput
} from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { siftApi } from "../api/client";
import { EmptyState } from "../components/EmptyState";
import { ErrorBanner } from "../components/ErrorBanner";
import { LoadingRows } from "../components/LoadingRows";
import { ModalSheet } from "../components/ModalSheet";
import { PrimaryButton } from "../components/PrimaryButton";
import { ScreenHeader } from "../components/ScreenHeader";
import { useSiftStore } from "../store/useSiftStore";
import { colors, radii, spacing, touchTargetMin, typography } from "../theme/tokens";
import type { AllowedContact, WhatsAppContactItem } from "../types";

interface PickableNumber {
  key: string;
  name: string;
  number: string;
  label: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "#";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function ContactsScreen() {
  const backendUrl = useSiftStore((s) => s.backendUrl);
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

  const [waModalVisible, setWaModalVisible] = useState(false);
  const [waSearch, setWaSearch] = useState("");
  const [waSelectedPhones, setWaSelectedPhones] = useState<string[]>([]);

  const contactsQuery = useQuery({
    queryKey: ["contacts", backendUrl],
    queryFn: () => siftApi.listContacts(backendUrl)
  });

  const waContactsQuery = useQuery({
    queryKey: ["whatsapp-contacts", backendUrl, waSearch],
    queryFn: () => siftApi.listWhatsAppContacts(backendUrl, waSearch),
    enabled: waModalVisible
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["contacts", backendUrl] });
    void queryClient.invalidateQueries({ queryKey: ["whatsapp-contacts", backendUrl] });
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

  const selectWaMutation = useMutation({
    mutationFn: (phoneNumbers: string[]) =>
      siftApi.selectWhatsAppContacts(backendUrl, { phoneNumbers }),
    onSuccess: () => {
      setWaModalVisible(false);
      setWaSelectedPhones([]);
      invalidate();
    },
    onError: (err) => {
      Alert.alert(
        "Could not add contacts",
        err instanceof Error ? err.message : "Failed to save selected WhatsApp contacts."
      );
    }
  });

  const syncWaMutation = useMutation({
    mutationFn: () => siftApi.syncWhatsAppContacts(backendUrl),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["whatsapp-contacts", backendUrl] });
      setTimeout(() => {
        void waContactsQuery.refetch();
      }, 1500);
      if (result.count === 0) {
        Alert.alert(
          "Sync requested",
          "Asked WhatsApp to resend your contact list. Pull down in a few seconds."
        );
      }
    },
    onError: (err) => {
      Alert.alert(
        "Could not sync contacts",
        err instanceof Error ? err.message : "Make sure WhatsApp is connected in Settings."
      );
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

  const openWhatsAppImport = () => {
    setWaSearch("");
    setWaSelectedPhones([]);
    setWaModalVisible(true);
  };

  const toggleWaSelection = (phone: string) => {
    setWaSelectedPhones((prev) =>
      prev.includes(phone) ? prev.filter((item) => item !== phone) : [...prev, phone]
    );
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
          : "Unable to read phone contacts. Enter the number manually."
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
    if (!q) return deviceNumbers;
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
    Alert.alert("Remove contact?", `Messages from ${contact.display_name} will be ignored.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => deleteMutation.mutate(contact.id)
      }
    ]);
  };

  const displayedContacts = contactsQuery.data?.contacts ?? [];

  const renderContact = ({ item }: { item: AllowedContact }) => (
    <Surface elevation={1} style={styles.cardSurface}>
      <Pressable
        onPress={() => openEdit(item)}
        android_ripple={{ color: "rgba(11, 93, 75, 0.08)" }}
        style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      >
        <Avatar.Text
          size={42}
          label={getInitials(item.display_name)}
          style={item.is_active ? styles.avatarActive : styles.avatarMuted}
          color={item.is_active ? colors.accentOnSoft : colors.inkTertiary}
          labelStyle={styles.avatarLabel}
        />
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
          color={colors.accent}
          accessibilityLabel={`Track messages from ${item.display_name}`}
        />
      </Pressable>
    </Surface>
  );

  const renderWaContact = ({ item }: { item: WhatsAppContactItem }) => {
    const selected = waSelectedPhones.includes(item.phone_number);
    const title = item.name?.trim() || item.notify_name?.trim() || `+${item.phone_number}`;
    const showNotify =
      Boolean(item.name?.trim()) &&
      Boolean(item.notify_name?.trim()) &&
      item.name?.trim() !== item.notify_name?.trim();

    return (
      <Pressable
        onPress={() => toggleWaSelection(item.phone_number)}
        android_ripple={{ color: "rgba(11, 93, 75, 0.1)" }}
        style={({ pressed }) => [
          styles.pickerRow,
          selected && styles.pickerRowSelected,
          pressed && styles.rowPressed
        ]}
      >
        <Checkbox
          status={selected ? "checked" : "unchecked"}
          color={colors.accent}
          uncheckedColor={colors.inkTertiary}
          onPress={() => toggleWaSelection(item.phone_number)}
        />
        <View style={styles.rowBody}>
          <Text style={styles.rowTitle}>{title}</Text>
          {showNotify ? <Text style={styles.notifySub}>{`~${item.notify_name}`}</Text> : null}
          <Text style={styles.rowMono}>{`+${item.phone_number}`}</Text>
        </View>
        {item.is_allowed ? (
          <View style={styles.allowedBadge}>
            <Text style={styles.allowedBadgeText}>Tracked</Text>
          </View>
        ) : null}
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScreenHeader
        title="Contacts"
        subtitle={`${displayedContacts.filter((c) => c.is_active).length} actively tracked`}
        rightSlot={<PrimaryButton label="Add" icon="plus" onPress={openCreate} variant="tonal" />}
      />

      <View style={styles.actionButtonsRow}>
        <View style={styles.flex}>
          <PrimaryButton
            label="Import from WhatsApp"
            icon="whatsapp"
            onPress={openWhatsAppImport}
            variant="primary"
          />
        </View>
        <View style={styles.phoneBookWrap}>
          <PrimaryButton
            label={pickerLoading ? "..." : "Phone Book"}
            icon="account-box-outline"
            onPress={() => void openDevicePicker()}
            variant="secondary"
            disabled={pickerLoading}
          />
        </View>
      </View>

      <Surface elevation={0} style={styles.infoNote}>
        <MaterialCommunityIcons name="shield-check-outline" size={16} color={colors.accent} />
        <Text style={styles.infoNoteText}>
          Only selected contacts will be tracked and categorized. All other WhatsApp chats are ignored.
        </Text>
      </Surface>

      {contactsQuery.isError ? (
        <ErrorBanner
          title="Could not load contacts"
          message={`Unable to reach ${backendUrl}.`}
          onRetry={() => void contactsQuery.refetch()}
        />
      ) : null}

      {contactsQuery.isLoading ? (
        <View style={styles.loadingWrap}>
          <LoadingRows count={3} />
        </View>
      ) : (
        <FlatList
          data={displayedContacts}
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
              title="No tracked contacts yet"
              message="Tap Import from WhatsApp to pick specific chats, or add a number manually."
              actionLabel="Import from WhatsApp"
              onAction={openWhatsAppImport}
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
          icon="account-box-outline"
          onPress={() => void openDevicePicker()}
          variant="tonal"
          disabled={pickerLoading}
        />

        <TextInput
          mode="outlined"
          label="Display Name"
          value={displayName}
          onChangeText={setDisplayName}
          style={styles.paperInput}
          placeholder="Booth A"
          autoCapitalize="words"
          outlineColor={colors.borderStrong}
          activeOutlineColor={colors.accent}
        />

        <TextInput
          mode="outlined"
          label="Phone Number (with country code)"
          value={phoneNumber}
          onChangeText={setPhoneNumber}
          style={styles.paperInput}
          placeholder="+91 98765 43210"
          keyboardType="phone-pad"
          outlineColor={colors.borderStrong}
          activeOutlineColor={colors.accent}
        />
        <Text style={styles.helperText}>
          Matched against normalized WhatsApp sender ID (digits only with country code).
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
        visible={waModalVisible}
        animationType="slide"
        onRequestClose={() => setWaModalVisible(false)}
      >
        <SafeAreaView style={styles.pickerSafe} edges={["top", "bottom"]}>
          <Surface elevation={0} style={styles.pickerHeader}>
            <Text style={styles.pickerTitle}>Import from WhatsApp</Text>
            <Button
              mode="text"
              onPress={() => setWaModalVisible(false)}
              textColor={colors.accent}
            >
              Cancel
            </Button>
          </Surface>
          <Divider style={styles.divider} />

          <Surface elevation={0} style={styles.pickerSearchWrap}>
            <Searchbar
              value={waSearch}
              onChangeText={setWaSearch}
              placeholder="Search name, notify name, or phone"
              placeholderTextColor={colors.inkTertiary}
              iconColor={colors.inkSecondary}
              style={styles.searchBar}
              elevation={0}
              autoCorrect={false}
            />
            <View style={styles.syncRow}>
              <Text style={styles.waModalHintFlex}>
                Only selected contacts will be tracked and categorized. All other WhatsApp chats are ignored.
              </Text>
              <PrimaryButton
                label="Sync"
                icon="refresh"
                onPress={() => syncWaMutation.mutate()}
                variant="tonal"
                loading={syncWaMutation.isPending}
              />
            </View>
          </Surface>
          <Divider style={styles.divider} />

          {waContactsQuery.isError ? (
            <ErrorBanner
              title="Could not load WhatsApp contacts"
              message="Link WhatsApp in Settings and make sure the backend is running."
              onRetry={() => void waContactsQuery.refetch()}
            />
          ) : null}

          {waContactsQuery.isLoading ? (
            <View style={styles.loadingWrap}>
              <LoadingRows count={5} />
            </View>
          ) : (
            <FlatList
              data={waContactsQuery.data?.contacts ?? []}
              keyExtractor={(item) => item.jid}
              renderItem={renderWaContact}
              ItemSeparatorComponent={() => <Divider style={styles.divider} />}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.pickerList}
              refreshControl={
                <RefreshControl
                  refreshing={waContactsQuery.isRefetching}
                  onRefresh={() => void waContactsQuery.refetch()}
                  colors={[colors.accent]}
                  tintColor={colors.accent}
                />
              }
              ListEmptyComponent={
                <EmptyState
                  title="No synced WhatsApp contacts yet"
                  message="Tap Sync to request your contact list from WhatsApp."
                  actionLabel="Sync Now"
                  onAction={() => syncWaMutation.mutate()}
                />
              }
            />
          )}

          <Surface elevation={2} style={styles.waFooter}>
            <PrimaryButton
              label={
                waSelectedPhones.length > 0
                  ? `Add Selected (${waSelectedPhones.length})`
                  : "Add Selected"
              }
              icon="check"
              onPress={() => selectWaMutation.mutate(waSelectedPhones)}
              disabled={waSelectedPhones.length === 0}
              loading={selectWaMutation.isPending}
            />
          </Surface>
        </SafeAreaView>
      </Modal>

      <Modal
        visible={pickerVisible}
        animationType="slide"
        onRequestClose={() => setPickerVisible(false)}
      >
        <SafeAreaView style={styles.pickerSafe} edges={["top", "bottom"]}>
          <Surface elevation={0} style={styles.pickerHeader}>
            <Text style={styles.pickerTitle}>Select Contact</Text>
            <Button
              mode="text"
              onPress={() => setPickerVisible(false)}
              textColor={colors.accent}
            >
              Cancel
            </Button>
          </Surface>
          <Divider style={styles.divider} />

          <Surface elevation={0} style={styles.pickerSearchWrap}>
            <Searchbar
              value={pickerQuery}
              onChangeText={setPickerQuery}
              placeholder="Search name or number"
              placeholderTextColor={colors.inkTertiary}
              iconColor={colors.inkSecondary}
              style={styles.searchBar}
              elevation={0}
              autoCorrect={false}
            />
          </Surface>
          <Divider style={styles.divider} />

          <FlatList
            data={filteredDeviceNumbers}
            keyExtractor={(item) => item.key}
            ItemSeparatorComponent={() => <Divider style={styles.divider} />}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.pickerList}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => handleSelectDeviceNumber(item)}
                android_ripple={{ color: "rgba(11, 93, 75, 0.1)" }}
                style={({ pressed }) => [styles.pickerRow, pressed && styles.rowPressed]}
              >
                <Avatar.Text
                  size={40}
                  label={getInitials(item.name)}
                  style={styles.avatarActive}
                  color={colors.accentOnSoft}
                  labelStyle={styles.avatarLabel}
                />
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
  flex: {
    flex: 1
  },
  phoneBookWrap: {
    minWidth: 120
  },
  actionButtonsRow: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm
  },
  infoNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm + 2,
    paddingHorizontal: spacing.md - 2,
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.md,
    backgroundColor: colors.accentSoft
  },
  infoNoteText: {
    ...typography.bodySmall,
    fontSize: 12,
    flex: 1,
    color: colors.accentOnSoft
  },
  loadingWrap: {
    marginTop: spacing.md
  },
  listContent: {
    paddingVertical: spacing.xs,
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
  avatarActive: {
    backgroundColor: colors.accentSoft
  },
  avatarMuted: {
    backgroundColor: colors.surfaceLow
  },
  avatarLabel: {
    fontSize: 14,
    fontWeight: "700"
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
  notifySub: {
    ...typography.bodySmall,
    fontSize: 12
  },
  rowMono: {
    ...typography.mono,
    marginTop: 2
  },
  paperInput: {
    marginTop: spacing.md,
    backgroundColor: colors.surface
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
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    paddingVertical: spacing.xs + 2,
    backgroundColor: colors.surface
  },
  pickerTitle: {
    ...typography.rowTitle,
    fontSize: 18
  },
  divider: {
    backgroundColor: colors.border
  },
  pickerSearchWrap: {
    padding: spacing.md,
    backgroundColor: colors.surface
  },
  searchBar: {
    backgroundColor: colors.surfaceLow,
    borderRadius: radii.pill
  },
  syncRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: spacing.sm
  },
  waModalHintFlex: {
    ...typography.bodySmall,
    fontSize: 12,
    flex: 1,
    color: colors.inkSecondary
  },
  pickerList: {
    paddingVertical: spacing.xs
  },
  pickerRow: {
    minHeight: touchTargetMin + 16,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    backgroundColor: colors.surface,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm
  },
  pickerRowSelected: {
    backgroundColor: colors.accentSoft
  },
  allowedBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.xs,
    backgroundColor: colors.accentSoft
  },
  allowedBadgeText: {
    ...typography.label,
    fontSize: 11,
    color: colors.accentOnSoft
  },
  pickerLabelTag: {
    ...typography.label,
    fontSize: 11,
    color: colors.inkTertiary
  },
  waFooter: {
    padding: spacing.md,
    backgroundColor: colors.surface
  }
});
