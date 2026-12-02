import { TaskStatus } from "@repo/shared";

export const colors = {
  light: {
    primary: "#7663C8",
    primaryForeground: "#FFFFFF",
    background: "#F7F7FB",
    foreground: "#1D1C2B",
    card: "#FFFFFF",
    cardForeground: "#1D1C2B",
    popover: "#FFFFFF",
    popoverForeground: "#1D1C2B",
    secondary: "#EDE9FE",
    secondaryForeground: "#563B9E",
    muted: "#ECE9F5",
    mutedForeground: "#6B687E",
    accent: "#EDE9FE",
    accentForeground: "#563B9E",
    destructive: "#C5303E",
    destructiveForeground: "#FFFFFF",
    border: "#E6E4F0",
    input: "#E6E4F0",
    ring: "#7663C8",
  },
  dark: {
    primary: "#8D7CD6",
    primaryForeground: "#FFFFFF",
    background: "#141320",
    foreground: "#F3F2F8",
    card: "#1D1B2B",
    cardForeground: "#F3F2F8",
    popover: "#1D1B2B",
    popoverForeground: "#F3F2F8",
    secondary: "#2D2942",
    secondaryForeground: "#E9E5FA",
    muted: "#262338",
    mutedForeground: "#A5A1BA",
    accent: "#2D2942",
    accentForeground: "#E9E5FA",
    destructive: "#E04F5E",
    destructiveForeground: "#FFFFFF",
    border: "#322E46",
    input: "#322E46",
    ring: "#8D7CD6",
  },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 20,
  xl: 28,
  xxl: 36,
} as const;

export const radius = {
  control: 6,
  button: 10,
  input: 10,
  card: 14,
  panel: 14,
  dialog: 16,
  pill: 999,
} as const;

export const typography = {
  display: { size: 30, weight: "700" as const },
  heading: { size: 18, weight: "600" as const },
  body: { size: 15, weight: "400" as const },
  caption: { size: 13, weight: "500" as const },
  metadata: { size: 12, weight: "500" as const },
} as const;

export const taskStatusColors: Record<
  TaskStatus,
  { background: string; foreground: string; border: string; label: string }
> = {
  [TaskStatus.Todo]: {
    background: "#F1EFF7",
    foreground: "#6B687E",
    border: "#E6E4F0",
    label: "To do",
  },
  [TaskStatus.InProgress]: {
    background: "#EDE9FE",
    foreground: "#563B9E",
    border: "#D8CFF9",
    label: "In progress",
  },
  [TaskStatus.InReview]: {
    background: "#FEF3DC",
    foreground: "#9C6514",
    border: "#F9DFAA",
    label: "In review",
  },
  [TaskStatus.Completed]: {
    background: "#E6F4EE",
    foreground: "#2D7A56",
    border: "#BCE3D1",
    label: "Completed",
  },
  [TaskStatus.Cancelled]: {
    background: "#FDE8EB",
    foreground: "#C5303E",
    border: "#F8C2C9",
    label: "Cancelled",
  },
};

export const theme = {
  colors: {
    primary: colors.light.primary,
    primaryText: colors.light.primary,
    primarySoft: colors.light.secondary,
    background: colors.light.background,
    surface: colors.light.card,
    text: colors.light.foreground,
    muted: colors.light.mutedForeground,
    border: colors.light.border,
  },
  spacing: {
    xs: spacing.xs,
    sm: spacing.sm,
    md: spacing.md,
    lg: spacing.lg,
    xl: spacing.xl,
  },
  radius: {
    input: radius.input,
    panel: radius.panel,
  },
  typography: {
    title: 26,
    heading: typography.heading.size,
    body: typography.body.size,
    caption: typography.caption.size,
  },
  shadow: { shadowColor: "#1D1C2B", shadowOpacity: 0.04, shadowRadius: 8 },
  status: { success: "#2D7A56", warning: "#9C6514", error: "#C5303E" },
} as const;
