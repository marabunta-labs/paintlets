import { far } from './color.ts'
import { nearest } from './palette.ts'

/** Squared distance from each pixel to the nearest one of another zone, or to the edge of the picture. */
export function inside(map: ArrayLike<number>, w: number, h: number): Float32Array {
  const g = new Float32Array(w * h), out = new Float32Array(w * h)
  for (let x = 0; x < w; x++) {
    for (let y = 0, run = 0; y < h; y++) { const p = y * w + x; run = y && map[p] === map[p - w] ? run + 1 : 1; g[p] = run }
    for (let y = h - 1, run = 0; y >= 0; y--) { const p = y * w + x; run = y < h - 1 && map[p] === map[p + w] ? run + 1 : 1; if (run < g[p]) g[p] = run }
  }
  const v = new Int32Array(w + 2), z = new Float32Array(w + 3)
  for (let y = 0; y < h; y++) for (let from = 0, to; from < w; from = to) {
    const row = y * w
    for (to = from + 1; to < w && map[row + to] === map[row + from];) to++
    // lower envelope of the parabolas of this run, with a zero at each side
    const f = (x: number) => (x < from || x >= to ? 0 : g[row + x] ** 2)
    let k = 0
    v[0] = from - 1; z[0] = -Infinity; z[1] = Infinity
    for (let q = from; q <= to; q++) {
      let s = 0
      for (;; k--) { s = (f(q) + q * q - f(v[k]) - v[k] * v[k]) / (2 * (q - v[k])); if (s > z[k]) break }
      v[++k] = q; z[k] = s; z[k + 1] = Infinity
    }
    for (let x = from, j = 0; x < to; x++) { while (z[j + 1] < x) j++; out[row + x] = (x - v[j]) ** 2 + f(v[j]) }
  }
  return out
}

/** Numbers the connected patches of one colour. */
export function patches(map: ArrayLike<number>, w: number, h: number) {
  const id = new Int32Array(w * h).fill(-1), stack = new Int32Array(w * h), first: number[] = []
  for (let p = 0; p < id.length; p++) if (id[p] < 0) {
    const n = first.push(p) - 1
    let top = 0
    for (stack[top++] = p, id[p] = n; top;) {
      const q = stack[--top], x = q % w
      for (const r of [x ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w]) if (r >= 0 && r < id.length && id[r] < 0 && map[r] === map[p]) { id[r] = n; stack[top++] = r }
    }
  }
  return { id, first }
}

const even = (map: Uint8Array, p: number, w: number) => { const k = map[p]; return map[p - 1] === k && map[p + 1] === k && map[p - w] === k && map[p + w] === k && map[p - w - 1] === k && map[p - w + 1] === k && map[p + w - 1] === k && map[p + w + 1] === k }

/** Pixels change to the colour of most of their neighbours unless theirs is much better. */
export function settle(map: Uint8Array, lab: Float32Array, colors: Float32Array, w: number, h: number, pull: number, turns: number) {
  const votes = new Float32Array(colors.length / 3)
  for (let t = 0; t < turns; t++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x, seen: number[] = []
    if (x && y && x < w - 1 && y < h - 1 && even(map, p, w)) continue
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h) {
      const k = map[p + dy * w + dx]
      if (!votes[k]) seen.push(k)
      votes[k] += dx && dy ? 0.7 : 1
    }
    if (seen.length > 1 || seen[0] !== map[p]) {
      let best = map[p], min = far(lab, p * 3, colors, best * 3) - pull * votes[best]
      for (const k of seen) { const c = far(lab, p * 3, colors, k * 3) - pull * votes[k]; if (c < min) { min = c; best = k } }
      map[p] = best
    }
    for (const k of seen) votes[k] = 0
  }
}

/** Joins each patch that is too small to the neighbour most like it, starting with the smallest. `small` says how big it is for what it should be: from 1 on it stays. */
export function join(map: Uint8Array, lab: Float32Array, colors: Float32Array, w: number, h: number, small: (patch: { area: number; first: number; id: number; detail: number }) => number, detail: Float32Array) {
  const { id, first } = patches(map, w, h), n = first.length
  const area = new Float64Array(n), sums = new Float64Array(n * 3), fine = new Float64Array(n), color = first.map((p) => map[p]), parent = Int32Array.from(first, (_, i) => i)
  const near: Map<number, number>[] = first.map(() => new Map())
  const touch = (a: number, b: number) => { near[a].set(b, (near[a].get(b) ?? 0) + 1); near[b].set(a, (near[b].get(a) ?? 0) + 1) }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x, a = id[p]
    area[a]++; fine[a] += detail[p]
    for (let c = 0; c < 3; c++) sums[a * 3 + c] += lab[p * 3 + c]
    if (x && id[p - 1] !== a) touch(a, id[p - 1])
    if (y && id[p - w] !== a) touch(a, id[p - w])
  }
  const lack = (a: number) => small({ area: area[a], first: first[a], id: a, detail: fine[a] / area[a] })
  // a queue in buckets, from the most lacking to the least
  const B = 64, queue: number[][] = Array.from({ length: B }, () => []), put = (a: number) => { const s = lack(a); if (s < 1) queue[Math.floor(s * B)].push(a) }
  for (let a = 0; a < n; a++) put(a)
  let joined = 0
  for (let b = 0; b < B;) {
    const a = queue[b].pop()
    if (a === undefined) { b++; continue }
    if (parent[a] !== a) continue
    const s = lack(a)
    if (s >= 1) continue
    if (Math.floor(s * B) > b) { queue[Math.floor(s * B)].push(a); continue }
    const mean = [sums[a * 3] / area[a], sums[a * 3 + 1] / area[a], sums[a * 3 + 2] / area[a]]
    let to = -1, min = Infinity
    for (const [o, edge] of near[a]) { const c = (far(mean, 0, colors, color[o] * 3) + 1e-4) / Math.sqrt(edge); if (c < min) { min = c; to = o } }
    if (to < 0) continue
    const even = area[to] < area[a] * 2
    parent[a] = to; joined++
    area[to] += area[a]; fine[to] += fine[a]
    for (let c = 0; c < 3; c++) sums[to * 3 + c] += sums[a * 3 + c]
    const merge = (from: number, into: number) => { for (const [o, edge] of near[from]) { near[o].delete(from); if (o !== into) { near[into].set(o, (near[into].get(o) ?? 0) + edge); near[o].set(into, near[into].get(o)!) } } near[from].clear() }
    merge(a, to)
    // two of about the same size meet halfway
    if (even) color[to] = nearest([sums[to * 3] / area[to], sums[to * 3 + 1] / area[to], sums[to * 3 + 2] / area[to]], 0, colors)
    for (const o of [...near[to].keys()]) if (color[o] === color[to]) {
      parent[o] = to; area[to] += area[o]; fine[to] += fine[o]
      for (let c = 0; c < 3; c++) sums[to * 3 + c] += sums[o * 3 + c]
      merge(o, to)
    }
    const again = lack(to)
    if (again < 1) queue[Math.max(b, Math.floor(again * B))].push(to)
  }
  const root = (a: number) => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a }
  for (let p = 0; p < id.length; p++) map[p] = color[root(id[p])]
  return joined
}

/** Removes the parts too thin to paint, and lets the patches around grow over them. */
export function trim(map: Uint8Array, lab: Float32Array, colors: Float32Array, w: number, h: number, thin: Float32Array) {
  const d = inside(map, w, h), core = new Uint8Array(w * h)
  for (let p = 0; p < core.length; p++) core[p] = d[p] >= thin[p] ** 2 ? 1 : 0
  const away = inside(core, w, h), free = new Uint8Array(w * h)
  let edge: number[] = []
  for (let p = 0; p < core.length; p++) if (!core[p] && !reach(core, away, p, w, h, thin[p])) { free[p] = 1; edge.push(p) }
  const around = (p: number) => { const x = p % w; return [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w].filter((q) => q >= 0 && q < free.length) }
  while (edge.length) {
    const set: [number, number][] = [], rest: number[] = []
    for (const p of edge) {
      let best = -1, min = Infinity
      for (const q of around(p)) if (!free[q]) { const c = far(lab, p * 3, colors, map[q] * 3); if (c < min) { min = c; best = map[q] } }
      if (best < 0) rest.push(p); else set.push([p, best])
    }
    if (!set.length) break
    for (const [p, k] of set) { map[p] = k; free[p] = 0 }
    edge = rest
  }
}
/** Whether there is a core pixel nearer than `r`. `away` also counts the edge of the picture, which is no core. */
function reach(core: Uint8Array, away: Float32Array, p: number, w: number, h: number, r: number) {
  if (away[p] >= r * r) return false
  const x = p % w, y = (p - x) / w, k = Math.ceil(r)
  if (x >= k && y >= k && x < w - k && y < h - k) return true
  for (let v = Math.max(0, y - k); v <= Math.min(h - 1, y + k); v++) for (let u = Math.max(0, x - k); u <= Math.min(w - 1, x + k); u++) if (core[v * w + u] && (u - x) ** 2 + (v - y) ** 2 < r * r) return true
  return false
}
