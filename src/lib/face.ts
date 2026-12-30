import type { Pt } from './lines.ts'

// points of MediaPipe's face mesh
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
const PARTS = [
  [33, 160, 158, 133, 153, 144], [362, 385, 387, 263, 373, 380], // eyes
  [70, 63, 105, 66, 107], [336, 296, 334, 293, 300], // brows
  [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185], // lips
  [98, 97, 2, 326, 327, 4], // nose
]

/** How fine each pixel has to be for faces to be recognised, in a picture `wide` mm wide on paper: most in the eyes and the mouth, some in the rest. */
export function faceDetail(faces: Pt[][], w: number, h: number, wide: number): Float32Array {
  const fine = new Float32Array(w * h)
  for (const f of faces) {
    const size = Math.hypot(f[454].x - f[234].x, f[454].y - f[234].y, f[10].x - f[152].x, f[10].y - f[152].y)
    const mark = (points: number[], grow: number, value: number) => {
      const poly = points.map((i) => f[i]), xs = poly.map((p) => p.x), ys = poly.map((p) => p.y)
      const [x0, x1] = [Math.max(0, Math.floor(Math.min(...xs) - grow * 2)), Math.min(w - 1, Math.ceil(Math.max(...xs) + grow * 2))], [y0, y1] = [Math.max(0, Math.floor(Math.min(...ys) - grow * 2)), Math.min(h - 1, Math.ceil(Math.max(...ys) + grow * 2))]
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        let odd = false, near = Infinity
        poly.forEach((a, i) => {
          const b = poly[(i + 1) % poly.length], t = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / ((b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1)))
          near = Math.min(near, Math.hypot(a.x + (b.x - a.x) * t - x, a.y + (b.y - a.y) * t - y))
          if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) odd = !odd
        })
        // full inside and as far as `grow`, and then less and less
        const v = value * (odd ? 1 : Math.max(0, Math.min(1, 2 - near / grow))), p = y * w + x
        if (v > fine[p]) fine[p] = v
      }
    }
    // no number fits in the eyes of a small face, but without them it is nobody
    const mm = (size * wide) / w, little = Math.max(0, Math.min(1, (110 - mm) / 50))
    mark(OVAL, size * 0.06, 0.6 + 0.4 * little)
    for (const part of PARTS) mark(part, size * 0.035, 1 + little)
  }
  return fine
}
