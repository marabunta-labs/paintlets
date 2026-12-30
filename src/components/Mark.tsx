import { useRef, useState } from 'react'
import type { Box, Source, Stroke } from '../lib/images'
import type { Pt } from '../lib/lines'

/** The chosen part of the photo, with what has been marked on it. With `onStroke` it can be marked. */
export default function Mark({ source, box, strokes, size, label, onStroke }: { source: Source; box: Box; strokes: Stroke[]; size: number; label: string; onStroke?: (s: Stroke) => void }) {
  const [now, setNow] = useState<Pt[]>([]), ref = useRef<SVGSVGElement>(null)
  const { width: W, height: H } = source.canvas
  const at = (e: React.PointerEvent): Pt => { const r = ref.current!.getBoundingClientRect(); return { x: box.x + ((e.clientX - r.left) / r.width) * box.w, y: box.y + ((e.clientY - r.top) / r.height) * box.h } }
  const line = (s: Stroke, i: number) => <polyline key={i} points={[s.pts[0], ...s.pts].map((p) => `${p.x * W},${p.y * H}`).join(' ')} strokeWidth={s.size * W} />
  return (
    <svg ref={ref} className={onStroke ? 'photo marking' : 'photo'} viewBox={`${box.x * W} ${box.y * H} ${box.w * W} ${box.h * H}`} style={{ '--ratio': (box.w * W) / (box.h * H) } as React.CSSProperties} role="img" aria-label={label}
      onPointerDown={(e) => { if (!onStroke || !e.isPrimary) return; e.currentTarget.setPointerCapture(e.pointerId); setNow([at(e)]) }}
      onPointerMove={(e) => { if (now.length && e.isPrimary) setNow([...now, at(e)]) }}
      onPointerUp={() => { if (now.length) onStroke?.({ size, pts: now }); setNow([]) }} onPointerCancel={() => setNow([])}>
      <image href={source.url} width={W} height={H} />
      {onStroke && <g className="marks">{[...strokes, ...(now.length ? [{ size, pts: now }] : [])].map(line)}</g>}
    </svg>
  )
}
