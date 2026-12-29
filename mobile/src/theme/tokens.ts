import type { TextStyle } from "react-native";

export const colors = {
  canvas: "#F6F4EF",
  surface: "#FFFFFF",
  surfaceLow: "#EFECE4",
  surfaceSubtle: "#EAE6DC",
  surfacePressed: "#E1DCD0",
  border: "#DFDAD0",
  borderStrong: "#C4BEB0",

  ink: "#16181A",
  inkSecondary: "#484C54",
  inkTertiary: "#61666F",

  accent: "#0B5D4B",
  accentPressed: "#08483A",
  accentSoft: "#D6ECE4",
  accentBorder: "#A8D2C3",
  accentOnSoft: "#063B2F",

  slate: "#1B4965",
  slateSoft: "#DCEAF2",

  amber: "#8F4F06",
  amberSoft: "#FCEAD0",
  amberBorder: "#E7C186",
  amberOnSoft: "#5C3202",

  danger: "#A82020",
  dangerSoft: "#FBE9E9",
  dangerBorder: "#E4B0B0",

  onAccent: "#FFFFFF",
  overlay: "rgba(22, 24, 26, 0.44)"
} as const;

export const categoryDotPalette: Record<string, string> = {
  "single digit": "#0B5D4B",
  "double digit": "#1B4965",
  "triple digit": "#6D4C41",
  "triple into single": "#4A5D23",
  "unclear / needs review": "#B45309"
};

export function getCategoryAccentColor(name: string): string {
  const key = name.trim().toLowerCase();
  return categoryDotPalette[key] ?? colors.slate;
}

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
  xs: 6,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999
} as const;

export const typography = {
  pageTitle: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "700" as const,
    letterSpacing: -0.6,
    color: colors.ink
  },
  sectionTitle: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700" as const,
    letterSpacing: 0.8,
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
