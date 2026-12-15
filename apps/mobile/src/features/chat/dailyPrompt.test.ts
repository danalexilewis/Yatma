import { describe, expect, it, vi } from "vite-plus/test";
import { dailyPrompt } from "./dailyPrompt";

vi.mock("react-native", () => ({ AppState: {} }));

describe("daily prompt", () => {
  it("stays stable through a local day and changes over New Year", () => {
    const morning = dailyPrompt(new Date(2026, 11, 31, 1));
    expect(dailyPrompt(new Date(2026, 11, 31, 23, 59))).toBe(morning);
    expect(dailyPrompt(new Date(2027, 0, 1, 0, 1))).not.toBe(morning);
  });
});
