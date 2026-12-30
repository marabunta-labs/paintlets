import { useRef } from 'react'
import { fit, type Box, type Source } from '../lib/images'
import type { Pt } from '../lib/lines'

const LEAST = 0.08
type Grip = { x: -1 | 0 | 1; y: -1 | 0 | 1 }

/** The photo with a frame to choose which part to paint: it moves from inside and grows from its corners. */
export default function Crop({ source, box, ratio, label, onChange }: { source: Source; box: Box; ratio: number | null; label: string; onChange: (b: Box) => void }) {
  const ref = useRef<SVGSVGElement>(null), held = useRef<{ grip: Grip; from: Pt; box: Box } | null>(null)
  const { width: W, height: H } = source.canvas, r = Math.max(W, H) / 50
  const at = (e: React.PointerEvent): Pt => { const q = ref.current!.getBoundingClientRect(); return { x: (e.clientX - q.left) / q.width, y: (e.clientY - q.top) / q.height } }
  const move = (b: Box, dx: number, dy: number): Box => ({ ...b, x: Math.max(0, Math.min(1 - b.w, b.x + dx)), y: Math.max(0, Math.min(1 - b.h, b.y + dy)) })
  const down = (e: React.PointerEvent) => {
    const p = at(e), q = ref.current!.getBoundingClientRect()
    // fingers need some room around the corners
    const near = (v: number, edge: number, size: number) => Math.abs(v - edge) * size < 28
    const x = near(p.x, box.x, q.width) ? -1 : near(p.x, box.x + box.w, q.width) ? 1 : 0, y = near(p.y, box.y, q.height) ? -1 : near(p.y, box.y + box.h, q.height) ? 1 : 0
    const inside = p.x > box.x && p.x < box.x + box.w && p.y > box.y && p.y < box.y + box.h
    if (!(x && y) && !inside) return
    e.currentTarget.setPointerCapture(e.pointerId)
    held.current = { grip: x && y ? { x, y } : { x: 0, y: 0 }, from: p, box }
  }
  const drag = (e: React.PointerEvent) => {
    const h = held.current
    if (!h) return
    const p = at(e), dx = p.x - h.from.x, dy = p.y - h.from.y, b = h.box
    if (!h.grip.x) return onChange(move(b, dx, dy))
    // the opposite corner stays where it is
    const ax = h.grip.x > 0 ? b.x : b.x + b.w, ay = h.grip.y > 0 ? b.y : b.y + b.h
    let w = Math.max(LEAST, Math.min(h.grip.x > 0 ? 1 - ax : ax, b.w + dx * h.grip.x)), t = Math.max(LEAST, Math.min(h.grip.y > 0 ? 1 - ay : ay, b.h + dy * h.grip.y))
    if (ratio) { const s = fit({ x: 0, y: 0, w, h: t }, ratio, W / H); w = s.w; t = s.h }
    onChange({ x: h.grip.x > 0 ? ax : ax - w, y: h.grip.y > 0 ? ay : ay - t, w, h: t })
  }
  const keys = (e: React.KeyboardEvent) => {
    const by = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key]
    const grow = e.key === '+' ? 1.05 : e.key === '-' ? 1 / 1.05 : 0
    if (by) onChange(move(box, by[0] * 0.02, by[1] * 0.02))
    else if (grow) { const k = Math.min(grow, 1 / box.w, 1 / box.h), w = box.w * k, h = box.h * k; if (Math.min(w, h) >= LEAST) onChange(move({ x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h }, 0, 0)) }
    else return
    e.preventDefault()
  }
  const x = box.x * W, y = box.y * H, w = box.w * W, h = box.h * H
  return (
    <svg ref={ref} className="photo crop" viewBox={`0 0 ${W} ${H}`} style={{ '--ratio': W / H } as React.CSSProperties} tabIndex={0} role="group" aria-label={label}
      onPointerDown={down} onPointerMove={drag} onPointerUp={() => { held.current = null }} onPointerCancel={() => { held.current = null }} onKeyDown={keys}>
      <image href={source.url} width={W} height={H} />
      <path d={`M0 0H${W}V${H}H0ZM${x} ${y}H${x + w}V${y + h}H${x}Z`} fillRule="evenodd" fill="#000" opacity=".55" />
      <rect x={x} y={y} width={w} height={h} fill="none" stroke="#fff" strokeWidth={r / 5} />
      {[[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r={r} fill="#fff" stroke="#be185d" strokeWidth={r / 4} />)}
    </svg>
  )
}
