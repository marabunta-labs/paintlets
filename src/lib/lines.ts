/** Lines between zones, each one drawn once and shared by the two zones it separates, so they always fit together. */
export type Pt = { x: number; y: number }
export type Line = { left: number; right: number; pts: Pt[]; closed: boolean }

/** Follows the edges between pixels of different zones. Outside the picture is zone -1. */
export function trace(id: Int32Array, w: number, h: number): Line[] {
  const W = w + 1, at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : id[y * w + x])
  // edges leaving each corner: right, down, left, up
  const zones = (x: number, y: number, d: number): [number, number] => (d === 0 ? [at(x, y - 1), at(x, y)] : d === 1 ? [at(x, y), at(x - 1, y)] : d === 2 ? [at(x - 1, y), at(x - 1, y - 1)] : [at(x - 1, y - 1), at(x, y - 1)])
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1], used = new Uint8Array(W * (h + 1) * 4)
  const ways = (x: number, y: number) => [0, 1, 2, 3].filter((d) => { const [l, r] = zones(x, y, d); return l !== r })
  const lines: Line[] = []
  const walk = (x0: number, y0: number, d0: number) => {
    const [left, right] = zones(x0, y0, d0), pts: Pt[] = [{ x: x0, y: y0 }]
    let x = x0, y = y0, d = d0, closed = false
    for (;;) {
      used[(y * W + x) * 4 + d] = 1
      x += DX[d]; y += DY[d]
      used[(y * W + x) * 4 + ((d + 2) % 4)] = 1
      pts.push({ x, y })
      const next = ways(x, y)
      if (next.length !== 2) break
      if (x === x0 && y === y0) { closed = true; break }
      d = next.find((e) => e !== (d + 2) % 4)!
    }
    lines.push({ left, right, pts, closed })
  }
  const corners: number[] = []
  for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) { const n = ways(x, y).length; if (n > 2) corners.push(y * W + x) }
  for (const c of corners) for (const d of ways(c % W, Math.floor(c / W))) if (!used[c * 4 + d]) walk(c % W, Math.floor(c / W), d)
  for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) for (const d of ways(x, y)) if (!used[(y * W + x) * 4 + d]) walk(x, y, d)
  return lines
}

/** Rounds the steps of the pixels off, keeping the ends in place. Points on the edge of the picture stay on it. */
export function round(l: Line, w: number, h: number, turns: number, step: number): Line {
  let p = l.pts
  const n = p.length, rim = p.map((q) => q.x === 0 || q.y === 0 || q.x === w || q.y === h)
  if (l.left < 0 || l.right < 0) return { ...l, pts: p.filter((q, i) => !i || i === n - 1 || (q.x - p[i - 1].x) * (p[i + 1].y - q.y) !== (q.y - p[i - 1].y) * (p[i + 1].x - q.x)) }
  // shrinking and growing in turns keeps the size of small zones
  for (let t = 0; t < turns * 2; t++) {
    const k = t % 2 ? -0.53 : 0.5
    p = p.map((q, i) => {
      if (!l.closed && (!i || i === n - 1)) return q
      if (rim[i]) return q
      const a = i ? p[i - 1] : p[n - 2], b = i < n - 1 ? p[i + 1] : p[1]
      return { x: q.x + k * ((a.x + b.x) / 2 - q.x), y: q.y + k * ((a.y + b.y) / 2 - q.y) }
    })
  }
  return { ...l, pts: thin(p, step) }
}

/** Drops the points that change the line by less than `step` (Douglas-Peucker). */
function thin(p: Pt[], step: number): Pt[] {
  const keep = new Uint8Array(p.length), jobs: [number, number][] = [[0, p.length - 1]]
  keep[0] = keep[p.length - 1] = 1
  if (p.length > 3 && p[0].x === p[p.length - 1].x && p[0].y === p[p.length - 1].y) { const m = p.length >> 1; keep[m] = 1; jobs.splice(0, 1, [0, m], [m, p.length - 1]) }
  for (let j; (j = jobs.pop());) {
    const [a, b] = j, dx = p[b].x - p[a].x, dy = p[b].y - p[a].y, len = Math.hypot(dx, dy) || 1
    let top = step, best = -1
    for (let i = a + 1; i < b; i++) { const d = Math.abs((p[i].x - p[a].x) * dy - (p[i].y - p[a].y) * dx) / len; if (d > top) { top = d; best = i } }
    if (best > 0) { keep[best] = 1; jobs.push([a, best], [best, b]) }
  }
  return p.filter((_, i) => keep[i])
}
