import { MD3LightTheme, type MD3Theme } from "react-native-paper";
import { colors } from "./tokens";

export const siftPaperTheme: MD3Theme = {
  ...MD3LightTheme,
  roundness: 4,
  colors: {
    ...MD3LightTheme.colors,
    primary: colors.accent,
    onPrimary: colors.onAccent,
    primaryContainer: colors.accentSoft,
    onPrimaryContainer: colors.accentOnSoft,
    secondary: colors.slate,
    onSecondary: colors.onAccent,
    secondaryContainer: colors.slateSoft,
    onSecondaryContainer: colors.slate,
    tertiary: colors.amber,
    onTertiary: colors.onAccent,
    tertiaryContainer: colors.amberSoft,
    onTertiaryContainer: colors.amberOnSoft,
    background: colors.canvas,
    onBackground: colors.ink,
    surface: colors.surface,
    onSurface: colors.ink,
    surfaceVariant: colors.surfaceLow,
    onSurfaceVariant: colors.inkSecondary,
    outline: colors.borderStrong,
    outlineVariant: colors.border,
    error: colors.danger,
    onError: colors.onAccent,
    errorContainer: colors.dangerSoft,
    onErrorContainer: colors.danger,
    elevation: {
      level0: "transparent",
      level1: colors.surface,
      level2: colors.surfaceLow,
      level3: colors.surfaceSubtle,
      level4: colors.surfaceSubtle,
      level5: colors.surfacePressed
    }
  }
};
