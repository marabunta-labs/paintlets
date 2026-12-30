import assert from 'node:assert/strict'
import { test } from 'node:test'
import { keepBest, rounds, type Seen } from '../src/lib/heads.ts'
import type { Pt } from '../src/lib/lines.ts'

/** A face of 100 x 140 around a centre, turned by `angle`, with only the points that matter in place. */
function face(cx: number, cy: number, angle = 0): Pt[] {
  const at = (x: number, y: number) => ({ x: cx + x * Math.cos(angle) - y * Math.sin(angle), y: cy + x * Math.sin(angle) + y * Math.cos(angle) })
  const points = Array.from({ length: 478 }, () => at(0, 0))
  points[10] = at(0, -70); points[152] = at(0, 70); points[234] = at(-50, 0); points[454] = at(50, 0)
  return points
}

test('any face up to 40% of a square is whole in one of them, whatever the shape of the photo', () => {
  for (const [W, H] of [[1000, 600], [600, 1000], [1910, 616], [800, 800]]) for (const round of rounds(W, H)) {
    const size = round[0].w * 0.4 - 0.01
    for (const t of round) assert.ok(t.w === t.h && t.x >= 0 && t.y >= 0 && t.x + t.w <= W + 0.001 && t.y + t.h <= H + 0.001)
    for (let x = 0; x <= W - size; x += 7) for (let y = 0; y <= H - size; y += 7) assert.ok(round.some((t) => x >= t.x - 0.001 && y >= t.y - 0.001 && x + size <= t.x + t.w + 0.001 && y + size <= t.y + t.h + 0.001), `${W}x${H} at ${x},${y}`)
  }
})

test('a face seen twice counts once, and the whole one stays', () => {
  const W = 1000, H = 600, share = (t: { x: number; y: number; w: number; h: number }, ps: Pt[]) => ps.map((p) => ({ x: (p.x - t.x) / t.w, y: (p.y - t.y) / t.h }))
  const half = { x: 0, y: 0, w: 320, h: 600 }, full = { x: 0, y: 0, w: W, h: H }
  let found: Seen[] = keepBest([], share(half, face(300, 200)), half, W, H)
  assert.equal(found[0].whole, false)
  found = keepBest(found, share(full, face(302, 200)), full, W, H)
  assert.equal(found.length, 1)
  assert.equal(found[0].whole, true)
  // someone right beside, in a wide photo
  assert.equal(keepBest(found, share(full, face(402, 200)), full, W, H).length, 2)
})
