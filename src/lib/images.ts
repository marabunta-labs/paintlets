import type { Pt } from './lines.ts'

const canvas = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) })
const pen = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: true })!

/** A part of the photo, with everything from 0 to 1. */
export type Box = { x: number; y: number; w: number; h: number }
/** A stroke of the brush, with everything as a share of the width of the photo, except y, of its height. */
export type Stroke = { size: number; pts: Pt[] }
export type Source = { canvas: HTMLCanvasElement; url: string }

/** The biggest box of that shape in the middle of another one. `ratio` is width between height, once on the photo. */
export function fit(b: Box, ratio: number | null, photo: number): Box {
  if (!ratio) return b
  const now = (b.w / b.h) * photo, w = now > ratio ? (b.w * ratio) / now : b.w, h = now > ratio ? b.h : (b.h * now) / ratio
  return { x: b.x + (b.w - w) / 2, y: b.y + (b.h - h) / 2, w, h }
}

/** Reads a photo, reduced so that its longest side is at most `max`. */
export async function fromFile(file: Blob, max: number): Promise<Source> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    await new Promise((ok, fail) => { img.onload = ok; img.onerror = () => fail(new Error('image')); img.src = url })
    // SVG files without a size report 0
    const w = img.naturalWidth || max, h = img.naturalHeight || max, k = Math.min(1, max / Math.max(w, h)), c = canvas(w * k, h * k), g = pen(c)
    g.fillStyle = '#fff'
    g.fillRect(0, 0, c.width, c.height)
    g.drawImage(img, 0, 0, c.width, c.height)
    return { canvas: c, url: c.toDataURL('image/jpeg', 0.9) }
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** That part of the photo with about `pixels` pixels. */
export function cut(s: Source, b: Box, pixels: number): ImageData {
  const { width: W, height: H } = s.canvas, w = b.w * W, h = b.h * H, k = Math.sqrt(pixels / (w * h)), c = canvas(w * k, h * k), g = pen(c)
  g.imageSmoothingQuality = 'high'
  g.drawImage(s.canvas, b.x * W, b.y * H, w, h, 0, 0, c.width, c.height)
  return g.getImageData(0, 0, c.width, c.height)
}

/** What the brush covers in that part of the photo, from 0 to 255 for each pixel, or null if nothing. */
export function covered(strokes: Stroke[], b: Box, w: number, h: number): Uint8Array | null {
  if (!strokes.length) return null
  const c = canvas(w, h), g = pen(c)
  g.lineCap = g.lineJoin = 'round'
  for (const s of strokes) {
    g.lineWidth = (s.size / b.w) * w
    g.beginPath()
    s.pts.forEach((p, i) => { const x = ((p.x - b.x) / b.w) * w, y = ((p.y - b.y) / b.h) * h; if (!i) g.moveTo(x, y); g.lineTo(x, y) })
    g.stroke()
  }
  const d = g.getImageData(0, 0, w, h).data, out = Uint8Array.from({ length: w * h }, (_, p) => d[p * 4 + 3])
  return out.some((v) => v) ? out : null
}
