import type { Pt } from './lines.ts'

export type Tile = { x: number; y: number; w: number; h: number }
export type Seen = { x: number; y: number; size: number; whole: boolean; points: Pt[] }

/** The finder only sees big faces, so it looks at squares of the photo, smaller each round, that overlap enough to hold any face it can see in them. */
export function rounds(W: number, H: number): Tile[][] {
  const short = Math.min(W, H)
  const starts = (length: number, side: number) => {
    const n = Math.ceil((length - side) / (side * 0.6) - 1e-9) + 1
    return Array.from({ length: n }, (_, i) => (n > 1 ? (i * (length - side)) / (n - 1) : 0))
  }
  return [1, 0.5, 0.3, 0.19].map((share) => short * share).filter((side, i) => !i || side >= 120)
    .map((side) => starts(H, side).flatMap((y) => starts(W, side).map((x) => ({ x, y, w: side, h: side }))))
}

/** Adds a face seen in a tile (points from 0 to 1 inside it) unless it was already there. One cut by the edge of its tile gives way to a whole one. */
export function keepBest(found: Seen[], points: Pt[], t: Tile, W: number, H: number): Seen[] {
  const at = points.map((p) => ({ x: t.x + p.x * t.w, y: t.y + p.y * t.h }))
  const xs = at.map((p) => p.x), ys = at.map((p) => p.y)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const out = (edge: number, limit: number, beyond: boolean) => beyond && Math.abs(edge - limit) > 1 // the edge of the photo itself does not count
  const whole = !(out(t.x, 0, x0 <= t.x + 1) || out(t.y, 0, y0 <= t.y + 1) || out(t.x + t.w, W, x1 >= t.x + t.w - 1) || out(t.y + t.h, H, y1 >= t.y + t.h - 1))
  const seen: Seen = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, size: Math.max(x1 - x0, y1 - y0), whole, points: at }
  const same = found.find((b) => Math.hypot(seen.x - b.x, seen.y - b.y) < Math.max(seen.size, b.size) * 0.5)
  if (!same) return [...found, seen]
  return whole && !same.whole ? found.map((b) => (b === same ? seen : b)) : found
}

/** How far from upright a face is, from the chin (152) to the top of the forehead (10). */
export const tilt = ({ points: p }: Seen) => Math.abs(Math.atan2(p[10].x - p[152].x, p[152].y - p[10].y))
