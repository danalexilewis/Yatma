/** One named colour theme. Light and dark each keep their own accent so both stay readable. */
export type Accent = {
  readonly id: string;
  readonly label: string;
  readonly light: string;
  readonly dark: string;
  readonly onLight: string;
  readonly onDark: string;
};

export const accents = [
  {
    id: "pine",
    label: "Pine",
    light: "#1B8A52",
    dark: "#3DDC97",
    onLight: "#FFFFFF",
    onDark: "#042816",
  },
  {
    id: "ocean",
    label: "Ocean",
    light: "#2F6FED",
    dark: "#8EB0FF",
    onLight: "#FFFFFF",
    onDark: "#061433",
  },
  {
    id: "teal",
    label: "Teal",
    light: "#0E8A86",
    dark: "#5EE0D6",
    onLight: "#FFFFFF",
    onDark: "#042624",
  },
  {
    id: "violet",
    label: "Violet",
    light: "#6E56CF",
    dark: "#C4B5FD",
    onLight: "#FFFFFF",
    onDark: "#1A1033",
  },
  {
    id: "amber",
    label: "Amber",
    light: "#D97706",
    dark: "#F6C453",
    onLight: "#2A1D05",
    onDark: "#2A1D05",
  },
  {
    id: "coral",
    label: "Coral",
    light: "#E36A3A",
    dark: "#FFB088",
    onLight: "#FFFFFF",
    onDark: "#2A1208",
  },
  {
    id: "rose",
    label: "Rose",
    light: "#E5486A",
    dark: "#FF8FAB",
    onLight: "#FFFFFF",
    onDark: "#2A0A14",
  },
  {
    id: "slate",
    label: "Slate",
    light: "#3E4856",
    dark: "#D5DCE6",
    onLight: "#FFFFFF",
    onDark: "#12161C",
  },
] as const satisfies readonly Accent[];

export type AccentId = (typeof accents)[number]["id"];

/** Resolve a theme id, falling back to Pine when a stored value is no longer known. */
export function accentById(id: string): (typeof accents)[number] {
  const match = accents.find((accent) => accent.id === id);
  if (match) return match;
  const pine = accents[0];
  if (!pine) throw new Error("Pine theme is missing");
  return pine;
}

export function isAccentId(value: unknown): value is AccentId {
  return accents.some((accent) => accent.id === value);
}
