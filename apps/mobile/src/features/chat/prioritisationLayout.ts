/** Inclusive CSS width of iPad mini portrait. At this width and below the live card fills the thread pane. */
export const PRIORITISATION_COMPACT_MAX_WIDTH = 768;

/** Compact panes fill the thread viewport; wider panes grow with the card. */
export function prioritisationFillsPane(width: number): boolean {
  return width <= PRIORITISATION_COMPACT_MAX_WIDTH;
}

/**
 * Live-card height on compact panes. Matches the thread viewport so scrolling
 * the card into view fills the pane. Desktop does not use this.
 */
export function compactCardMinHeight(paneHeight: number): number | undefined {
  if (paneHeight <= 0) return undefined;
  return paneHeight;
}
