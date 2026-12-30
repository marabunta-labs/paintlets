import assert from 'node:assert/strict'
import { test } from 'node:test'
import { paint, type Painting, type Photo } from '../src/lib/painting.ts'
import type { Pt } from '../src/lib/lines.ts'
import { draw as drawing, outlines, tall } from '../src/lib/picture.ts'
import { OVERLAP, PAPERS, pages, room, single, tiles, toSvg, whole, widthFor, type Print } from '../src/lib/sheet.ts'
import { inside, patches } from '../src/lib/zones.ts'
import { far, toHex, toLab, type Lab } from '../src/lib/color.ts'

const draw = (w: number, h: number, at: (x: number, y: number) => [number, number, number]): Photo => {
  const data = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set([...at(x, y), 255], (y * w + x) * 4)
  return { width: w, height: h, data }
}
// smooth hills of colour with noise on top, the same on every run
const noise = (x: number, y: number) => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return (v - Math.floor(v)) * 50 - 25 }
const hills = draw(360, 280, (x, y) => [128 + 110 * Math.sin(x / 31) + noise(x, y), 128 + 110 * Math.cos(y / 23 + x / 90) + noise(y, x), 128 + 90 * Math.sin((x + y) / 47) + noise(x + 7, y)])
const settings = { wide: 100, colors: 16, room: 1.6, auto: 0.06 }

const within = (rings: Pt[][], x: number, y: number) => {
  let odd = false
  for (const r of rings) r.forEach((a, i) => { const b = r[(i + 1) % r.length]; if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) odd = !odd })
  return odd
}
const check = (p: Painting) => {
  const shapes = outlines(p)
  p.zones.forEach((z, i) => {
    for (const s of z.spots) assert.ok(within(shapes[i], s.x, s.y), `number of zone ${i} in its zone`)
    if (!z.done) for (const s of z.spots) assert.ok(tall(s.r, String(z.color + 1)) >= 1, 'numbers can be read')
  })
  for (const l of p.lines) if (l.left >= 0 && l.right >= 0) assert.notEqual(p.zones[l.left].color, p.zones[l.right].color)
}

test('every zone has its number inside, big enough to be read, and differs from the ones around', () => check(paint(hills, settings)))

test('no more colours than asked for, all in use and all different', () => {
  const p = paint(hills, settings), n = p.colors.length / 3
  assert.ok(n > 8 && n <= 16)
  assert.deepEqual([...new Set(p.zones.map((z) => z.color))].sort((a, b) => a - b), Array.from({ length: n }, (_, i) => i))
  for (let a = 0; a < n; a++) for (let b = 0; b < a; b++) assert.ok(far(p.colors, a * 3, p.colors, b * 3) > 0.02 ** 2)
})

test('zones cover the whole picture', () => {
  const p = paint(hills, settings)
  assert.ok(Math.abs(p.zones.reduce((t, z) => t + z.area, 0) - p.w * p.h) < 1)
})

test('two flat halves give two zones, and a plain photo gives one', () => {
  const half = paint(draw(200, 100, (x) => (x < 100 ? [220, 30, 30] : [30, 30, 220])), settings)
  assert.equal(half.zones.length, 2)
  check(half)
  assert.equal(paint(draw(120, 90, () => [90, 90, 90]), settings).zones.length, 1)
})

test('what is marked keeps details that would be lost', () => {
  const eye = draw(400, 400, (x, y) => (Math.hypot(x - 200, y - 200) < 3 ? [250, 250, 250] : [20, 20, 20])), s = { ...settings, auto: 0 }
  assert.equal(paint(eye, s).zones.length, 1)
  const p = paint(eye, { ...s, fine: new Float32Array(160000).fill(2) })
  assert.equal(p.zones.length, 2)
  assert.ok(p.zones.some((z) => z.done))
  // it is printed in its colour, without a number
  assert.equal(drawing(p, 'lines', 0, 0).filter((i) => i.t === 'fill').length, 1)
  assert.equal(drawing(p, 'lines', 0, 0).filter((i) => i.t === 'text').length, p.zones.find((z) => !z.done)!.spots.length)
})

test('distances to the edge of a zone are exact', () => {
  const w = 37, h = 29, map = Uint8Array.from({ length: w * h }, (_, p) => (Math.sin((p % w) / 4) + Math.cos(Math.floor(p / w) / 3) > 0.2 ? 1 : 0)), d = inside(map, w, h)
  for (let p = 0; p < map.length; p++) {
    let best = Infinity
    for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) if (x < 0 || y < 0 || x === w || y === h || map[y * w + x] !== map[p]) best = Math.min(best, (x - (p % w)) ** 2 + (y - Math.floor(p / w)) ** 2)
    assert.equal(d[p], best)
  }
  assert.equal(patches(map, w, h).first.length > 2, true)
})

test('a painting of any shape fits in its sheet, with all its colours', () => {
  for (const paper of Object.keys(PAPERS) as (keyof typeof PAPERS)[]) for (const ratio of [0.4, 0.75, 1, 1.5, 2.5]) for (const colors of [4, 13, 40]) {
    const print: Print = { paper, across: 1 }, w = widthFor(print, ratio, colors), p: Painting = { w, h: w / ratio, colors: new Float32Array(colors * 3), zones: [], lines: [] }, s = single(p, print, 'lines')
    const pts = s.items.flatMap((i) => (i.t === 'text' ? [{ x: i.x, y: i.y + i.size / 2 }] : i.paths.flat()))
    assert.ok(w > 60 && pts.every((q) => q.x >= 5 && q.y >= 5 && q.x <= s.w - 5 && q.y <= s.h - 5), `${paper} ${ratio} ${colors}`)
    assert.equal(s.items.filter((i) => i.t === 'text').length, colors)
  }
})

test('the sheets of a poster cover it all, and each one shares a strip with the next', () => {
  for (const across of [2, 3]) for (const ratio of [0.3, 0.7, 1, 1.4, 3]) {
    const print: Print = { paper: 'a4', across }, w = widthFor(print, ratio, 24), size = { w, h: w / ratio }, t = tiles(size, print), r = room(print, ratio > 1, 24)
    assert.ok(size.w <= r.w + 0.01 && size.h <= r.h + 0.01)
    assert.ok(t.cols <= across && t.rows <= across && Math.max(t.cols, t.rows) === across)
    assert.ok(t.cols * (t.a - OVERLAP) + OVERLAP >= size.w - 0.02 && t.rows * (t.b - OVERLAP) + OVERLAP >= size.h - 0.02)
    const p: Painting = { ...size, colors: new Float32Array(72), zones: [], lines: [] }, all = pages(p, print, true)
    assert.equal(all.length, t.cols * t.rows + 1)
    assert.ok(all.slice(0, -1).every((s) => s.clip!.w > 0 && s.clip!.h > 0))
    assert.match(toSvg(whole(p, 'lines')), /<\/svg>$/)
  }
})

test('colours survive the round trip, and blacks count as alike', () => {
  for (const c of [[0, 0, 0], [255, 255, 255], [200, 30, 40], [12, 90, 200], [128, 128, 128], [250, 220, 10]]) assert.equal(toHex([...toLab(Uint8Array.of(...c, 255))] as Lab), '#' + c.map((v) => v.toString(16).padStart(2, '0')).join(''))
  const [a, b, c] = [4, 12, 60].map((v) => toLab(Uint8Array.of(v, v, v, 255)))
  assert.ok(far(a, 0, b, 0) < 0.035 ** 2 && far(b, 0, c, 0) > 0.035 ** 2)
})
