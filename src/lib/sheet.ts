/** Lays the painting out on paper, in mm. SVG, PNG and PDF are made from it. */
import type { Pt } from './lines.ts'
import type { Painting } from './painting.ts'
import { draw, hex, type Item, type View } from './picture.ts'

export const PAPERS = { a4: [210, 297], a3: [297, 420], letter: [215.9, 279.4] } as const
export type Paper = keyof typeof PAPERS
/** `across` is how many sheets the painting takes from side to side, and up to as many from top to bottom. */
export type Print = { paper: Paper; across: number }
/** Only what is within `clip` is drawn, except for the last `loose` items. */
export type Sheet = { w: number; h: number; items: Item[]; clip?: { x: number; y: number; w: number; h: number }; loose?: number }

const MARGIN = 10
/** What two sheets of a poster share, to glue one over the other. */
export const OVERLAP = 10
const SWATCH = { w: 14.5, h: 12.5 }

const size = (p: Print, wide: boolean) => { const [w, h] = PAPERS[p.paper]; return wide ? [h, w] : [w, h] }
const rowsOf = (width: number, colors: number) => Math.ceil(colors / Math.floor(width / SWATCH.w))

/** The room for the painting. On a single sheet the colours go below it. */
export function room(p: Print, wide: boolean, colors: number) {
  const [w, h] = size(p, wide), a = w - 2 * MARGIN, b = h - 2 * MARGIN
  if (p.across === 1) return { w: a, h: b - rowsOf(a, colors) * SWATCH.h - 2 }
  return { w: a * p.across - OVERLAP * (p.across - 1), h: b * p.across - OVERLAP * (p.across - 1) }
}
/** Width in mm of a painting `ratio` times as wide as high. */
export function widthFor(p: Print, ratio: number, colors: number) {
  const r = room(p, ratio > 1, colors)
  return Math.min(r.w, r.h * ratio)
}

const box = (x: number, y: number, w: number, h: number): Pt[] => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }, { x, y }]

/** Every colour with its number. */
function key(p: Painting, x: number, y: number, width: number): Item[] {
  const each = Math.floor(width / SWATCH.w), n = p.colors.length / 3, gap = width / each
  return Array.from({ length: n }, (_, k): Item[] => {
    const a = x + (k % each) * gap, b = y + Math.floor(k / each) * SWATCH.h, frame = box(a + 0.8, b, gap - 1.6, 7)
    return [{ t: 'fill', paths: [frame], color: hex(p, k) }, { t: 'lines', paths: [frame], color: '#9ca3af', width: 0.15 }, { t: 'text', text: String(k + 1), x: a + gap / 2, y: b + 9.2, size: 3.6, color: '#374151', bold: true }]
  }).flat()
}

/** One sheet with the painting and its colours. */
export function single(p: Painting, print: Print, view: View): Sheet {
  const [w, h] = size(print, p.w > p.h), r = room(print, p.w > p.h, p.colors.length / 3)
  return { w, h, items: [...draw(p, view, MARGIN + (r.w - p.w) / 2, MARGIN), ...(view === 'done' ? [] : key(p, MARGIN, MARGIN + p.h + 5, r.w))] }
}

/** Where each sheet of a poster starts within the painting. */
export function tiles(p: { w: number; h: number }, print: Print) {
  const [w, h] = size(print, p.w > p.h), a = w - 2 * MARGIN, b = h - 2 * MARGIN
  const count = (long: number, each: number) => Math.max(1, Math.ceil((long - OVERLAP - 0.01) / (each - OVERLAP)))
  return { w, h, a, b, cols: count(p.w, a), rows: count(p.h, b) }
}

/** A poster in one piece, with its colours below: for a print shop. */
export function whole(p: Painting, view: View): Sheet {
  const w = p.w + 2 * MARGIN, colors = view === 'done' ? 0 : p.colors.length / 3
  return { w, h: p.h + 2 * MARGIN + (colors ? 5 + rowsOf(p.w, colors) * SWATCH.h : 0), items: [...draw(p, view, MARGIN, MARGIN), ...(colors ? key(p, MARGIN, MARGIN + p.h + 5, p.w) : [])] }
}

/** A poster on the screen, with the sheets it is made of. */
export function poster(p: Painting, print: Print, view: View): Sheet {
  const { a, b, cols, rows } = tiles(p, print), line = (x: number, y: number, u: number, v: number): Pt[] => [{ x, y }, { x: u, y: v }]
  const paths = [...Array.from({ length: cols - 1 }, (_, c) => line((c + 1) * (a - OVERLAP), 0, (c + 1) * (a - OVERLAP), p.h)), ...Array.from({ length: rows - 1 }, (_, r) => line(0, (r + 1) * (b - OVERLAP), p.w, (r + 1) * (b - OVERLAP)))]
  return { w: p.w, h: p.h, items: [...draw(p, view, 0, 0), { t: 'lines', paths, color: '#db2777', width: 0.8, dash: true }] }
}

/** What goes in the PDF: the sheet or sheets to paint, their colours, and the finished picture if wanted. */
export function pages(p: Painting, print: Print, withDone: boolean): Sheet[] {
  if (print.across === 1) return [single(p, print, 'lines'), ...(withDone ? [single(p, print, 'done')] : [])]
  const { w, h, a, b, cols, rows } = tiles(p, print), sheets: Sheet[] = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = MARGIN - c * (a - OVERLAP), y = MARGIN - r * (b - OVERLAP), right = Math.min(MARGIN + a, x + p.w), low = Math.min(MARGIN + b, y + p.h)
    // the sides that go over the sheets already glued are cut along the line
    const cuts = [...(c ? [[{ x: MARGIN, y: 0 }, { x: MARGIN, y: h }]] : []), ...(r ? [[{ x: 0, y: MARGIN }, { x: w, y: MARGIN }]] : [])]
    const marks: Item[] = [{ t: 'text', text: `${String.fromCharCode(65 + r)}${c + 1}`, x: w - MARGIN - 4, y: h - MARGIN / 2, size: 4, color: '#374151', bold: true }, ...(cuts.length ? [{ t: 'lines' as const, paths: cuts, color: '#9ca3af', width: 0.2, dash: true }] : [])]
    sheets.push({ w, h, items: [...draw(p, 'lines', x, y), ...marks], clip: { x: MARGIN, y: MARGIN, w: right - MARGIN, h: low - MARGIN }, loose: marks.length })
  }
  // the colours, and below how the painting ends up and how the sheets go
  const n = p.colors.length / 3, top = MARGIN + rowsOf(a, n) * SWATCH.h + 4, k = Math.min(a / p.w, (h - MARGIN - top) / p.h), x = (w - p.w * k) / 2
  const cells = Array.from({ length: rows * cols }, (_, i) => { const c = i % cols, r = Math.floor(i / cols), u = c * (a - OVERLAP), v = r * (b - OVERLAP); return { u, v, w: Math.min(a, p.w - u), h: Math.min(b, p.h - v), name: `${String.fromCharCode(65 + r)}${c + 1}` } })
  const map: Item[] = cells.flatMap((q): Item[] => [{ t: 'lines', paths: [box(x + q.u * k, top + q.v * k, q.w * k, q.h * k)], color: '#374151', width: 0.2, dash: true }, ...(withDone ? [] : [{ t: 'text' as const, text: q.name, x: x + (q.u + q.w / 2) * k, y: top + (q.v + q.h / 2) * k, size: 8, color: '#374151', bold: true }])])
  return [...sheets, { w, h, items: [...key(p, MARGIN, MARGIN, a), ...(withDone ? draw(p, 'done', x, top, k) : []), ...map] }]
}

const n = (v: number) => String(Math.round(v * 100) / 100)
const trace = (p: Pt[]) => p.map((q, i) => `${i ? 'L' : 'M'}${n(q.x)} ${n(q.y)}`).join('')

export function toSvg(s: Sheet): string {
  const parts = s.items.map((i) => {
    if (i.t === 'lines') return `<path d="${i.paths.map(trace).join('')}" fill="none" stroke="${i.color}" stroke-width="${i.width}" stroke-linejoin="round" stroke-linecap="round"${i.dash ? ' stroke-dasharray="2 2"' : ''}/>`
    if (i.t === 'fill') return `<path d="${i.paths.map((p) => `${trace(p)}Z`).join('')}" fill="${i.color}" fill-rule="evenodd"/>`
    return `<text x="${n(i.x)}" y="${n(i.y)}" dy=".36em" font-size="${n(i.size)}" fill="${i.color}"${i.bold ? ' font-weight="700"' : ''}>${i.text}</text>`
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(s.w)} ${n(s.h)}" width="${n(s.w)}mm" height="${n(s.h)}mm" font-family="Arial, Helvetica, sans-serif" text-anchor="middle"><rect width="${n(s.w)}" height="${n(s.h)}" fill="#fff"/>${parts.join('')}</svg>`
}
