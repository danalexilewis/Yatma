/**
 * Static light-palette aliases for call sites that cannot use hooks.
 * Prefer `useTheme()` so colour themes and dark mode stay in sync.
 */
export const colors = {
  brand: "#1B8A52",
  brandMuted: "#146B40",
  ink: "#17181C",
  paper: "#FFFFFF",
  muted: "#6B7280",
  border: "#E6E8EE",
  danger: "#D14343",
  do: "#D14343",
  schedule: "#2F6FED",
  delegate: "#B7791F",
  eliminate: "#6B7280",
  inbox: "#1B8A52",
  surface: "#FFFFFF",
} as const;
