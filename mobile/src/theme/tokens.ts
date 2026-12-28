import type { TextStyle } from "react-native";

export const colors = {
  canvas: "#F7F6F2",
  surface: "#FFFFFF",
  surfaceSubtle: "#F0EEE7",
  surfacePressed: "#E9E6DC",
  border: "#E2DFD6",
  borderStrong: "#C8C3B6",

  ink: "#17181A",
  inkSecondary: "#4E5158",
  inkTertiary: "#646870",

  accent: "#0F5C4D",
  accentPressed: "#0B463B",
  accentSoft: "#E6F2EE",
  accentBorder: "#B4D6CB",

  amber: "#8A4F0B",
  amberSoft: "#FCF1DE",
  amberBorder: "#E7C68E",

  danger: "#A62626",
  dangerSoft: "#FBEAEA",
  dangerBorder: "#E4B2B2",

  onAccent: "#FFFFFF",
  overlay: "rgba(23, 24, 26, 0.42)"
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48
} as const;

export const radii = {
  none: 0,
  sm: 6,
  md: 10,
  lg: 14,
  pill: 999
} as const;

export const typography = {
  pageTitle: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "700" as const,
    letterSpacing: -0.5,
    color: colors.ink
  },
  sectionTitle: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "700" as const,
    letterSpacing: 0.6,
    color: colors.inkSecondary
  },
  rowTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "600" as const,
    color: colors.ink
  },
  countLarge: {
    fontSize: 32,
    lineHeight: 36,
    fontWeight: "700" as const,
    fontVariant: ["tabular-nums"] as TextStyle["fontVariant"],
    letterSpacing: -0.6,
    color: colors.ink
  },
  countRow: {
    fontSize: 22,
    lineHeight: 26,
    fontWeight: "700" as const,
    fontVariant: ["tabular-nums"] as TextStyle["fontVariant"],
    color: colors.ink
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: "400" as const,
    color: colors.ink
  },
  bodySmall: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "400" as const,
    color: colors.inkSecondary
  },
  label: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600" as const,
    letterSpacing: 0.2,
    color: colors.inkSecondary
  },
  mono: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: "monospace",
    color: colors.inkSecondary
  }
} as const;

export const touchTargetMin = 48;
