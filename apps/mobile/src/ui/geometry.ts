import { StyleSheet } from "react-native";

/** Corners by role so related elements share a silhouette across screens. */
export const radius = {
  // Checkboxes and compact badges.
  detail: 4,
  // Covers and icon tiles.
  tile: 8,
  // Buttons, fields, and interactive rows.
  control: 10,
  // Cards, grouped content, and composers.
  card: 16,
  // Floating menus, dialogs, and sheets.
  overlay: 20,
  // Circles, chips, and progress tracks.
  round: 999,
} as const;

/** Hairlines separate touching surfaces. Outlines define the edge of a control or container. */
export const stroke = {
  divider: StyleSheet.hairlineWidth,
  outline: 1,
  // Completion rings and checkboxes.
  indicator: 1.5,
  selected: 2,
  // Quote rails, category edges, and drag insertion markers.
  emphasis: 3,
  focus: 3,
} as const;
