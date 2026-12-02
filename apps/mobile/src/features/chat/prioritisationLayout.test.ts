import { describe, expect, it } from "vite-plus/test";

import {
  compactCardMinHeight,
  PRIORITISATION_COMPACT_MAX_WIDTH,
  prioritisationFillsPane,
} from "./prioritisationLayout";

describe("prioritisation layout", () => {
  it("fills the pane at iPad mini portrait and below", () => {
    expect(PRIORITISATION_COMPACT_MAX_WIDTH).toBe(768);
    expect(prioritisationFillsPane(390)).toBe(true);
    expect(prioritisationFillsPane(744)).toBe(true);
    expect(prioritisationFillsPane(768)).toBe(true);
    expect(prioritisationFillsPane(769)).toBe(false);
    expect(prioritisationFillsPane(1280)).toBe(false);
  });

  it("uses the thread pane height as the compact card minimum", () => {
    expect(compactCardMinHeight(0)).toBeUndefined();
    expect(compactCardMinHeight(640)).toBe(640);
  });
});
