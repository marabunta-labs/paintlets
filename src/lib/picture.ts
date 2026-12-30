/** The finished painting and the one to paint, as things to draw in mm. */
import { toHex } from './color.ts'
import type { Pt } from './lines.ts'
import type { Painting } from './painting.ts'
import { labOf } from './palette.ts'

export type Item =
  | { t: 'lines'; paths: Pt[][]; width: number; color: string; dash?: boolean }
  /** Paths inside others are holes. */
  | { t: 'fill'; paths: Pt[][]; color: string }
  | { t: 'text'; text: string; x: number; y: number; size: number; color: string; bold?: boolean }
export type View = 'lines' | 'done'

export const INK = '#7c8696'

export const hex = (p: Painting, k: number) => toHex(labOf(p.colors, k))

/** The closed outlines of each zone, put together from its lines. */
export function outlines(p: Painting): Pt[][][] {
  const own: Pt[][][] = p.zones.map(() => [])
  for (const l of p.lines) { if (l.right >= 0) own[l.right].push(l.pts); if (l.left >= 0) own[l.left].push([...l.pts].reverse()) }
  const key = (q: Pt) => `${q.x},${q.y}`
  return own.map((parts) => {
    const from = new Map<string, Pt[][]>(), rings: Pt[][] = []
    for (const part of parts) { const k = key(part[0]); from.set(k, [...(from.get(k) ?? []), part]) }
    for (const list of from.values()) while (list.length) {
      const ring = [...list.pop()!], start = key(ring[0])
      while (key(ring[ring.length - 1]) !== start) ring.push(...from.get(key(ring[ring.length - 1]))!.pop()!.slice(1))
      rings.push(ring)
    }
    return rings
  })
}

/** Height in mm of a number that fits in a circle of radius `r`. */
export const tall = (r: number, text: string) => Math.min(3.2, r * (text.length > 1 ? 1.25 : 1.6))

/** The painting with its corner at `x`, `y`. */
export function draw(p: Painting, view: View, x: number, y: number, k = 1): Item[] {
  const put = (path: Pt[]) => path.map((q) => ({ x: x + q.x * k, y: y + q.y * k }))
  const shapes = view === 'done' || p.zones.some((z) => z.done) ? outlines(p) : []
  const filled = p.zones.flatMap((z, i): Item[] => {
    if (view === 'lines' && !z.done) return []
    const paths = shapes[i].map(put), color = hex(p, z.color)
    // a thin line of the same colour hides the gaps that viewers leave between shapes
    return [{ t: 'fill', paths, color }, ...(view === 'done' ? [{ t: 'lines' as const, paths, color, width: 0.15 }] : [])]
  })
  if (view === 'done') return filled
  return [
    ...filled,
    { t: 'lines', paths: p.lines.map((l) => put(l.pts)), color: INK, width: 0.18 },
    ...p.zones.flatMap((z) => (z.done ? [] : z.spots.map((s): Item => { const text = String(z.color + 1); return { t: 'text', text, x: x + s.x * k, y: y + s.y * k, size: (tall(s.r, text) / 0.72) * k, color: INK } }))),
  ]
}
