import type { Pt } from './lines.ts'
import { toSvg, type Sheet } from './sheet.ts'

export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

export const exportSvg = (s: Sheet, name: string) => download(new Blob([toSvg(s)], { type: 'image/svg+xml' }), `${name}.svg`)

/** More pixels than this and phones give an empty picture. */
const MOST = 16e6

/** 300 dpi, what printers ask for, or as many as fit in a poster. */
export async function exportPng(s: Sheet, name: string) {
  const url = URL.createObjectURL(new Blob([toSvg(s)], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    await new Promise((ok, fail) => { img.onload = ok; img.onerror = () => fail(new Error('png')); img.src = url })
    const k = Math.min(300 / 25.4, Math.sqrt(MOST / (s.w * s.h)))
    const c = Object.assign(document.createElement('canvas'), { width: Math.floor(s.w * k), height: Math.floor(s.h * k) })
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    download(await new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error('png'))), 'image/png')), `${name}.png`)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** One sheet per page, all as lines and shapes, so it prints sharp at any size. */
export async function exportPdf(sheets: Sheet[], name: string) {
  const { jsPDF } = await import('jspdf')
  const side = (s: Sheet) => (s.w > s.h ? 'landscape' : 'portrait')
  const pdf = new jsPDF({ unit: 'mm', format: [sheets[0].w, sheets[0].h], orientation: side(sheets[0]), compress: true })
  const go = (p: Pt[], close: boolean) => { p.forEach((q, i) => (i ? pdf.lineTo(q.x, q.y) : pdf.moveTo(q.x, q.y))); if (close) pdf.close() }
  sheets.forEach((s, page) => {
    if (page) pdf.addPage([s.w, s.h], side(s))
    pdf.setLineJoin('round').setLineCap('round')
    const c = s.clip, seen = (p: Pt[]) => !c || (p.some((q) => q.x > c.x) && p.some((q) => q.x < c.x + c.w) && p.some((q) => q.y > c.y) && p.some((q) => q.y < c.y + c.h))
    if (c) { pdf.saveGraphicsState(); pdf.rect(c.x, c.y, c.w, c.h, null); pdf.clip(); pdf.discardPath() }
    s.items.forEach((i, k) => {
      const loose = !!c && k >= s.items.length - s.loose!
      if (loose && k === s.items.length - s.loose!) pdf.restoreGraphicsState()
      if (i.t === 'text') {
        if (!loose && c && (i.x < c.x - 5 || i.x > c.x + c.w + 5 || i.y < c.y - 5 || i.y > c.y + c.h + 5)) return
        pdf.setFont('helvetica', i.bold ? 'bold' : 'normal').setFontSize((i.size * 72) / 25.4).setTextColor(i.color)
        pdf.text(i.text, i.x, i.y + i.size * 0.36, { align: 'center' })
        return
      }
      const paths = loose ? i.paths : i.paths.filter(seen)
      if (!paths.length) return
      if (i.t === 'fill') {
        pdf.setFillColor(i.color)
        // all of them, for holes to stay holes
        for (const p of i.paths) go(p, true)
        pdf.fillEvenOdd()
      } else {
        pdf.setDrawColor(i.color).setLineWidth(i.width).setLineDashPattern(i.dash ? [2, 2] : [], 0)
        for (const p of paths) go(p, false)
        pdf.stroke()
      }
    })
  })
  pdf.save(`${name}.pdf`)
}
