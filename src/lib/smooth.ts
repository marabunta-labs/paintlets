import { far } from './color.ts'

/** Turns a photo into flat patches with clear edges, as a painter would see it. */

/** Kuwahara filter: each pixel takes the mean of the calmest of the squares around it, so edges stay sharp. `radius` is given for each pixel. */
export function calm(lab: Float32Array, w: number, h: number, radius: Float32Array): Float32Array {
  // running sums of the three channels and of their squares, for the mean and the variance of any square
  const W = w + 1, sum = new Float64Array(W * (h + 1) * 4)
  for (let y = 0; y < h; y++) {
    const row = [0, 0, 0, 0]
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3, o = ((y + 1) * W + x + 1) * 4, L = lab[i], a = lab[i + 1], b = lab[i + 2]
      row[0] += L; row[1] += a; row[2] += b; row[3] += L * L + a * a + b * b
      for (let c = 0; c < 4; c++) sum[o + c] = sum[o + c - W * 4] + row[c]
    }
  }
  const out = new Float32Array(lab.length)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x, r = Math.max(1, Math.round(radius[p]))
    let total = 0, L = 0, a = 0, b = 0
    // four squares with a corner here and one around
    for (let k = 0; k < 5; k++) {
      const half = r >> 1
      const x0 = Math.max(0, k === 4 ? x - half : k & 1 ? x : x - r), x1 = Math.min(w, (k === 4 ? x + half : k & 1 ? x + r : x) + 1)
      const y0 = Math.max(0, k === 4 ? y - half : k & 2 ? y : y - r), y1 = Math.min(h, (k === 4 ? y + half : k & 2 ? y + r : y) + 1)
      const n = (x1 - x0) * (y1 - y0), A = (y0 * W + x0) * 4, B = (y0 * W + x1) * 4, C = (y1 * W + x0) * 4, D = (y1 * W + x1) * 4
      const mL = (sum[D] - sum[B] - sum[C] + sum[A]) / n, ma = (sum[D + 1] - sum[B + 1] - sum[C + 1] + sum[A + 1]) / n, mb = (sum[D + 2] - sum[B + 2] - sum[C + 2] + sum[A + 2]) / n
      const v = Math.max(0, (sum[D + 3] - sum[B + 3] - sum[C + 3] + sum[A + 3]) / n - mL * mL - ma * ma - mb * mb) + 1e-5
      const k2 = 1 / (v * v * v)
      total += k2; L += mL * k2; a += ma * k2; b += mb * k2
    }
    out[p * 3] = L / total; out[p * 3 + 1] = a / total; out[p * 3 + 2] = b / total
  }
  return out
}

/** What is lost between two versions of a picture, from 0 to 1 for each pixel: 1 in the worst `share` of it. */
export function lost(a: Float32Array, b: Float32Array, w: number, h: number, radius: number, share: number): Float32Array {
  const W = w + 1, sum = new Float64Array(W * (h + 1)), out = new Float32Array(w * h), r = Math.max(1, Math.round(radius))
  for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) { row += far(a, (y * w + x) * 3, b, (y * w + x) * 3); sum[(y + 1) * W + x + 1] = sum[y * W + x + 1] + row }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1)
    // what matters is seldom in the corners
    const aside = Math.hypot(x / w - 0.5, y / h - 0.5) / 0.71
    out[y * w + x] = ((sum[y1 * W + x1] - sum[y0 * W + x1] - sum[y1 * W + x0] + sum[y0 * W + x0]) / ((x1 - x0) * (y1 - y0))) * (1 - 0.6 * aside)
  }
  const some = out.filter((_, i) => i % 37 === 0).sort(), top = some[Math.floor(some.length * (1 - share))], low = some[Math.floor(some.length * (1 - share * 2.5))]
  for (let p = 0; p < out.length; p++) out[p] = Math.max(0, Math.min(1, (out[p] - low) / (top - low || 1)))
  return out
}

/** Makes lights lighter and darks darker than what is around, as much as `amount` says for each pixel: small features stand out. */
export function lift(lab: Float32Array, w: number, h: number, radius: number, amount: (p: number) => number) {
  const W = w + 1, sum = new Float64Array(W * (h + 1)), r = Math.round(radius)
  for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) { row += lab[(y * w + x) * 3]; sum[(y + 1) * W + x + 1] = sum[y * W + x + 1] + row }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = amount(y * w + x)
    if (!k) continue
    const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1), i = (y * w + x) * 3
    const mean = (sum[y1 * W + x1] - sum[y0 * W + x1] - sum[y1 * W + x0] + sum[y0 * W + x0]) / ((x1 - x0) * (y1 - y0))
    lab[i] = Math.max(0, Math.min(1, lab[i] + k * (lab[i] - mean)))
  }
}
