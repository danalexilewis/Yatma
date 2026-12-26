// Works out where something being dragged would land. Numbers are pixels down the page.
export type Box = { id: string; top: number; bottom: number }
export type Area = Box & { rows: Box[] }

// Where it goes: just before a row of a list, or last in it when `before` is null.
export type Place = { list: string; before: string | null }

export function placeAt(areas: Area[], y: number, draggedId: string): Place | null {
  const area = nearest(areas, y)
  if (!area) return null
  const rows = area.rows.toSorted((a, b) => a.top - b.top)
  const next = rows.findIndex((row) => (row.top + row.bottom) / 2 > y)
  // Letting go just above or below itself leaves it where it is.
  const from = rows.findIndex((row) => row.id === draggedId)
  const last = next < 0 && from >= 0 && from === rows.length - 1
  if (from >= 0 && (last || next === from || next === from + 1)) return null
  return { list: area.id, before: rows[next]?.id ?? null }
}

function nearest(areas: Area[], y: number) {
  const distance = ({ top, bottom }: Area) => Math.max(top - y, y - bottom, 0)
  return areas.toSorted((a, b) => distance(a) - distance(b)).at(0)
}

// Which of several equal boxes side by side holds a point.
export function columnAt(x: number, left: number, width: number, count: number) {
  return Math.max(0, Math.min(count - 1, Math.floor(((x - left) / width) * count)))
}

// How far to scroll next while something is held near the top or bottom edge. It is faster
// nearer the edge.
export function scrollStep(y: number, top: number, bottom: number) {
  const EDGE = 72
  const FASTEST = 14
  if (y < top + EDGE) return -Math.ceil(FASTEST * Math.min(1, (top + EDGE - y) / EDGE))
  if (y > bottom - EDGE) return Math.ceil(FASTEST * Math.min(1, (y - bottom + EDGE) / EDGE))
  return 0
}
