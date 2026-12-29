import React from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from "react-native";
import { Divider, IconButton, Surface, Text } from "react-native-paper";
import { colors, radii, spacing, typography } from "../theme/tokens";

interface ModalSheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

export function ModalSheet({ visible, title, onClose, children }: ModalSheetProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === "android" ? "height" : "padding"}
      >
        <Pressable
          style={[StyleSheet.absoluteFill, styles.scrim]}
          onPress={onClose}
          accessibilityLabel="Close dialog"
        />
        <Surface elevation={4} style={styles.sheet}>
          <View style={styles.handleWrap}>
            <View style={styles.handle} />
          </View>
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <IconButton
              icon="close"
              size={22}
              iconColor={colors.inkSecondary}
              onPress={onClose}
              accessibilityLabel="Close"
            />
          </View>
          <Divider style={styles.divider} />
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </Surface>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end"
  },
  scrim: {
    backgroundColor: colors.overlay
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    maxHeight: "88%"
  },
  handleWrap: {
    alignItems: "center",
    paddingTop: spacing.sm + 2,
    paddingBottom: spacing.xs
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.borderStrong
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: spacing.md + 4,
    paddingRight: spacing.xs,
    paddingBottom: spacing.xs
  },
  title: {
    ...typography.rowTitle,
    fontSize: 19
  },
  divider: {
    backgroundColor: colors.border
  },
  content: {
    padding: spacing.md + 4,
    paddingBottom: spacing.xl
  }
});
