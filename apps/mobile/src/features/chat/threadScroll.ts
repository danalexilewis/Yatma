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
    atBottom: overflow <= 48 || input.offset >= overflow - 80,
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
