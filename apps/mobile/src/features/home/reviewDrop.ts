import type { FutureSide } from "../../application/morningReviewPreference";

export type ReviewSection = "today" | "suggested";
export type ReviewSlot = { section: ReviewSection; beforeTaskId: string | null };
export type DropTarget = (ReviewSlot & { line: number | null }) | { section: "future" };
export type RowBounds = { id: string; top: number; height: number };

/** All bounds are relative to the list, including when it scrolls beneath a stationary finger. */
export function reviewDropTarget(
  point: { x: number; y: number },
  board: {
    width: number;
    height: number;
    split: number;
    today: RowBounds[];
    suggested: RowBounds[];
    gripCenter: number | null;
    side: FutureSide;
    edge: number;
  },
  source: string,
): DropTarget | null {
  const { x, y } = point;
  const { width, height, split, side, edge } = board;
  if (side === "right" ? x >= width - edge : x <= edge) return { section: "future" };
  if (x < -12 || x > width + 12 || y < -12 || y > height + 12) return null;
  const section = y < split ? "today" : "suggested";
  const rows = board[section];
  const index = rows.findIndex((row) => row.id === source);
  // Dropping on another grip's centre should move past it in the direction of travel.
  const next = rows.find((row, i) => {
    if (row.id === source) return false;
    const middle = row.top + (board.gripCenter ?? row.height / 2);
    return y < middle + (index >= 0 && i > index ? -1 : 1);
  });
  const beforeTaskId = next?.id ?? null;
  if (index >= 0 && (rows[index + 1]?.id ?? null) === beforeTaskId) return null;
  const last = rows.at(-1);
  const line = next?.top ?? (last ? last.top + last.height : null);
  return { section, beforeTaskId, line };
}
