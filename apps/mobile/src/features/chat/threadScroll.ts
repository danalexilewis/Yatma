export type ThreadScrollPlan =
  | { readonly type: "end"; readonly fillOlder: boolean }
  | { readonly type: "pin"; readonly offset: number }
  | { readonly type: "none" };

export type ThreadViewport = {
  readonly atBottom: boolean;
  readonly nearTop: boolean;
};

/** Reads a scroll position as "still on the latest line" or "close enough to the top to load history". */
export function readThreadViewport(input: {
  readonly offset: number;
  readonly viewport: number;
  readonly contentHeight: number;
}): ThreadViewport {
  const overflow = input.contentHeight - input.viewport;
  return {
    atBottom: overflow <= 48 || input.offset >= overflow - 24,
    nearTop: input.offset < 80 && overflow > 80,
  };
}

/**
 * Chooses how to react when the transcript's height changes.
 * Following the latest line scrolls to the end and fills a short viewport with older pages.
 * A prepend while the reader is looking upward holds the line they were on.
 */
export function planThreadScroll(input: {
  readonly following: boolean;
  readonly pendingFocus: boolean;
  readonly hasOlder: boolean;
  readonly grewUp: boolean;
  readonly viewport: number;
  readonly height: number;
  readonly previousHeight: number;
  readonly offset: number;
}): ThreadScrollPlan {
  const delta = input.height - input.previousHeight;
  if (input.following && !input.pendingFocus) {
    return {
      type: "end",
      fillOlder:
        input.viewport > 0 && input.height > 0 && input.height <= input.viewport + 1 && input.hasOlder,
    };
  }
  if (!input.pendingFocus && input.grewUp && delta > 0)
    return { type: "pin", offset: input.offset + delta };
  return { type: "none" };
}

export type StickPlan =
  | { readonly type: "none" }
  | { readonly type: "end" }
  | { readonly type: "offset"; readonly offset: number };

/**
 * One placement for a reader who is following the latest line.
 * A short transcript stays where flex-end already pinned it.
 * An offset already within a pixel is left alone so a second scroll cannot hitch the frame.
 * An unmeasured list falls back to scrolling to the end once.
 */
export function planStickToEnd(input: {
  readonly height: number;
  readonly viewport: number;
  readonly offset: number;
}): StickPlan {
  if (input.viewport <= 0 || input.height <= 0) return { type: "end" };
  const target = Math.max(0, input.height - input.viewport);
  if (target === 0 || Math.abs(input.offset - target) <= 1) return { type: "none" };
  return { type: "offset", offset: target };
}

/**
 * Follow-up after the list has laid out. Skip it when the first scroll already
 * named this offset, so the correction cannot cancel that move.
 */
export function planStickCorrection(input: {
  readonly height: number;
  readonly viewport: number;
  readonly issuedOffset: number | null;
}): StickPlan {
  const next = planStickToEnd({
    height: input.height,
    viewport: input.viewport,
    offset: input.issuedOffset ?? Number.NaN,
  });
  if (next.type !== "offset") return { type: "none" };
  if (input.issuedOffset !== null && Math.abs(next.offset - input.issuedOffset) <= 1)
    return { type: "none" };
  return next;
}
