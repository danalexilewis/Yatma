import { afterEach, expect, it, vi } from "vite-plus/test";

import { morningReviewCutoff } from "./morningReviewClock";

vi.mock("react-native", () => ({}));
vi.mock("../db/database", () => ({}));
vi.mock("../state/atoms", () => ({}));
vi.mock("../features/player/PlayerProvider", () => ({}));

afterEach(() => vi.unstubAllEnvs());

it("resolves the morning cutoff on the current local day", () => {
  const now = new Date(2026, 11, 15, 7, 59);
  expect(morningReviewCutoff(now, "08:00")).toBe(+new Date(2026, 11, 15, 8));
  expect(morningReviewCutoff(new Date(2026, 11, 16), "08:00")).toBe(+new Date(2026, 11, 16, 8));
});

it("uses the end of a DST gap and the first occurrence of a repeated time", () => {
  vi.stubEnv("TZ", "America/New_York");
  const spring = new Date("2026-03-08T08:00:00Z");
  expect(morningReviewCutoff(spring, "02:30")).toBe(+new Date("2026-03-08T07:00:00Z"));
  const fall = new Date("2026-11-01T06:15:00Z");
  expect(morningReviewCutoff(fall, "01:30")).toBe(+new Date("2026-11-01T05:30:00Z"));
});
