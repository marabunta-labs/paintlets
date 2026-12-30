/** From a photo to a picture to paint by numbers. */
import { toLab } from './color.ts'
import { round, trace, type Line, type Pt } from './lines.ts'
import { choose, nearest } from './palette.ts'
import { calm, lift, lost } from './smooth.ts'
import { inside, join, patches, settle, trim } from './zones.ts'

export type Photo = { width: number; height: number; data: Uint8ClampedArray | Uint8Array }
export type Settings = {
  /** Width of the picture on paper, in mm. */
  wide: number
  colors: number
  /** Radius in mm of the circle that has to fit in every zone, for its number. */
  room: number
  /** For each pixel, from 0 (normal) to 1 (the least room for a number) for faces, or what the user marks. Up to 2 for what is worth keeping even without a number. */
  fine?: Float32Array
  /** Share of the picture that gets finer by itself, where simplifying loses the most. */
  auto: number
}
/** A zone that is `done` has no room for a number: it is printed in its colour. */
export type Zone = { color: number; area: number; done: boolean; spots: (Pt & { r: number })[] }
/** Everything in mm. `colors` are in OKLab, three numbers each. */
export type Painting = { w: number; h: number; colors: Float32Array; zones: Zone[]; lines: Line[] }

/** The least room for a number, in mm: one figure about 1.4 mm high. */
const LEAST = 0.9
/** The least room for a zone without a number, in mm. */
const TINY = 0.35
/** How much the features of what matters stand out. More gives false shines. */
const LIFT = 0.3
/** Nothing smaller than this can be told, in pixels. */
const SHARP = 1.8

export function paint(photo: Photo, s: Settings, log: (step: string) => void = () => {}): Painting {
  const { width: w, height: h, data } = photo, n = w * h, per = w / s.wide // pixels per mm
  const lab = toLab(data), fine = Float32Array.from(s.fine ?? new Float32Array(n)), least = Math.min(Math.max(LEAST, (SHARP * 2) / per), s.room), tiny = Math.min(Math.max(TINY, SHARP / per), least)
  const roomAt = (detail: number) => (detail > 1 ? least + (tiny - least) * (detail - 1) : s.room + (least - s.room) * detail) * per
  log('start')
  if (s.auto) {
    const even = (r: number) => calm(lab, w, h, new Float32Array(n).fill(r * per))
    lost(even(least * 0.6), even(s.room * 1.3), w, h, s.room * per, s.auto).forEach((v, p) => { fine[p] = Math.max(fine[p], v) })
    log('auto')
  }
  const room = fine.map(roomAt), thin = room.map((v) => v * 0.45), weight = (s.fine ?? fine).map((v) => 1 + 8 * v * v)
  if (s.fine) lift(lab, w, h, s.room * 2.5 * per, (p) => LIFT * Math.min(1.5, s.fine![p]))
  let flat = calm(lab, w, h, room.map((v) => v * 0.9))
  flat = calm(flat, w, h, room.map((v) => v * 0.55))
  log('calm')
  const colors = choose(flat, weight, s.colors)
  log('colours')
  const map = new Uint8Array(n)
  for (let p = 0; p < n; p++) map[p] = nearest(flat, p * 3, colors)
  settle(map, flat, colors, w, h, 0.0006, 3)
  log('settle')
  // a zone needs some more than the circle of its number
  const enough = (detail: number) => 1.5 * Math.PI * roomAt(detail) ** 2
  join(map, flat, colors, w, h, (z) => z.area / enough(z.detail), fine)
  log('join')
  for (let turn = 0; turn < 6; turn++) {
    trim(map, flat, colors, w, h, thin)
    const d = inside(map, w, h), { id, first } = patches(map, w, h), wide = new Float32Array(first.length)
    for (let p = 0; p < n; p++) wide[id[p]] = Math.max(wide[id[p]], Math.sqrt(d[p]) / room[p])
    // too narrow for a number: they go, the narrowest first
    const gone = join(map, flat, colors, w, h, (z) => (z.id < wide.length && wide[z.id] < 1 ? Math.min(0.99, wide[z.id]) : 1), fine)
    log(`narrow ${gone}`)
    if (!gone) break
  }

  const { id, first } = patches(map, w, h), d = inside(id, w, h)
  const zones: Zone[] = first.map((p) => ({ color: map[p], area: 0, done: false, spots: [] })), best = new Int32Array(first.length).fill(-1)
  for (let p = 0; p < n; p++) { const z = id[p]; zones[z].area += 1 / per / per; if (best[z] < 0 || d[p] > d[best[z]]) best[z] = p }
  const spot = (p: number) => ({ x: ((p % w) + 0.5) / per, y: (Math.floor(p / w) + 0.5) / per, r: Math.sqrt(d[p]) / per })
  best.forEach((p, z) => { zones[z].spots.push(spot(p)); zones[z].done = zones[z].spots[0].r < LEAST * 0.9 })
  // long zones say their number again every so often
  const step = Math.max(1, Math.round(per))
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
    const p = y * w + x, z = zones[id[p]]
    if (z.area > 600 && d[p] > (2.2 * per) ** 2) { const q = spot(p); if (z.spots.every((o) => Math.hypot(o.x - q.x, o.y - q.y) > 45)) z.spots.push(q) }
  }
  log('spots')
  const mm = (l: Line): Line => ({ ...l, pts: l.pts.map((q) => ({ x: q.x / per, y: q.y / per })) })
  const lines = trace(id, w, h).map((l) => mm(round(l, w, h, 24, 0.25)))
  log('lines')

  // each colour becomes the mean of what it paints
  const sums = new Float64Array(colors.length + colors.length / 3)
  for (let p = 0; p < n; p++) { const k = map[p] * 4; for (let c = 0; c < 3; c++) sums[k + c] += lab[p * 3 + c]; sums[k + 3]++ }
  const light = (k: number) => -sums[k * 4] / sums[k * 4 + 3], used = [...new Set(zones.map((z) => z.color))]
  // the colours of the most small zones get the numbers with one figure, which fit better
  const small = (k: number) => zones.reduce((t, z) => t + (z.color === k && !z.done && z.spots[0].r < 1.5 ? 1 : 0), 0)
  used.sort((a, b) => small(b) - small(a))
  used.splice(0, used.length, ...used.slice(0, 9).sort((a, b) => light(a) - light(b)), ...used.slice(9).sort((a, b) => light(a) - light(b)))
  zones.forEach((z) => { z.color = used.indexOf(z.color) })
  return { w: w / per, h: h / per, colors: Float32Array.from(used.flatMap((k) => [0, 1, 2].map((c) => sums[k * 4 + c] / sums[k * 4 + 3]))), zones, lines }
}
