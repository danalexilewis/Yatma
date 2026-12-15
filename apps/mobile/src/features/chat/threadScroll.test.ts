import { describe, expect, it } from "vite-plus/test";

import {
  planStickCorrection,
  planStickToEnd,
  planThreadScroll,
  readThreadViewport,
} from "./threadScroll";

describe("conversation scroll", () => {
  it("treats a short transcript and the bottom edge as the latest line", () => {
    expect(readThreadViewport({ offset: 0, viewport: 700, contentHeight: 400 })).toEqual({
      atBottom: true,
      nearTop: false,
    });
    expect(readThreadViewport({ offset: 920, viewport: 700, contentHeight: 1600 })).toEqual({
      atBottom: true,
      nearTop: false,
    });
    expect(readThreadViewport({ offset: 850, viewport: 700, contentHeight: 1600 })).toEqual({
      atBottom: false,
      nearTop: false,
    });
    expect(readThreadViewport({ offset: 20, viewport: 700, contentHeight: 1600 })).toEqual({
      atBottom: false,
      nearTop: true,
    });
  });

  it("opens on the latest line and pulls older pages until the screen is full", () => {
    expect(
      planThreadScroll({
        following: true,
        pendingFocus: false,
        hasOlder: true,
        grewUp: false,
        viewport: 800,
        height: 420,
        previousHeight: 0,
        offset: 0,
      }),
    ).toEqual({ type: "end", fillOlder: true });
    expect(
      planThreadScroll({
        following: true,
        pendingFocus: false,
        hasOlder: true,
        grewUp: true,
        viewport: 800,
        height: 1400,
        previousHeight: 420,
        offset: 0,
      }),
    ).toEqual({ type: "end", fillOlder: false });
  });

  it("holds the reader's place when older messages are added above them", () => {
    expect(
      planThreadScroll({
        following: false,
        pendingFocus: false,
        hasOlder: true,
        grewUp: true,
        viewport: 800,
        height: 2200,
        previousHeight: 1400,
        offset: 30,
      }),
    ).toEqual({ type: "pin", offset: 830 });
  });

  it("leaves a reader who scrolled up where they are when a new reply arrives below", () => {
    expect(
      planThreadScroll({
        following: false,
        pendingFocus: false,
        hasOlder: true,
        grewUp: false,
        viewport: 800,
        height: 2300,
        previousHeight: 2200,
        offset: 400,
      }),
    ).toEqual({ type: "none" });
  });

  it("sticks to the latest line in one move", () => {
    expect(planStickToEnd({ height: 420, viewport: 800, offset: 0 })).toEqual({ type: "none" });
    expect(planStickToEnd({ height: 1600, viewport: 700, offset: 900 })).toEqual({ type: "none" });
    expect(planStickToEnd({ height: 1600, viewport: 700, offset: 880 })).toEqual({
      type: "offset",
      offset: 900,
    });
    expect(planStickToEnd({ height: 0, viewport: 0, offset: 0 })).toEqual({ type: "end" });
  });

  it("corrects only when layout moved the end past the scroll just issued", () => {
    expect(
      planStickCorrection({ height: 1600, viewport: 700, issuedOffset: 900 }),
    ).toEqual({ type: "none" });
    expect(
      planStickCorrection({ height: 1648, viewport: 700, issuedOffset: 900 }),
    ).toEqual({ type: "offset", offset: 948 });
    expect(planStickCorrection({ height: 0, viewport: 0, issuedOffset: null })).toEqual({
      type: "none",
    });
    expect(planStickCorrection({ height: 1600, viewport: 700, issuedOffset: null })).toEqual({
      type: "offset",
      offset: 900,
    });
  });

  it("does not fight a jump to a search result", () => {
    expect(
      planThreadScroll({
        following: false,
        pendingFocus: true,
        hasOlder: true,
        grewUp: true,
        viewport: 800,
        height: 3000,
        previousHeight: 1400,
        offset: 0,
      }),
    ).toEqual({ type: "none" });
  });
});
