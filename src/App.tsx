import { useEffect, useMemo, useState } from 'react'
import Crop from './components/Crop'
import Mark from './components/Mark'
import More from './components/More'
import { LANGS, useI18n, type Key, type Lang } from './i18n'
import { exportPdf, exportPng, exportSvg } from './lib/export'
import { findFaces } from './lib/faces'
import { covered, cut, fit, fromFile, type Box, type Source, type Stroke } from './lib/images'
import type { Pt } from './lib/lines'
import type { Painting } from './lib/painting'
import type { View } from './lib/picture'
import { pages, PAPERS, poster, room, single, tiles, toSvg, whole, widthFor, type Paper, type Print } from './lib/sheet'
import { track } from './lib/track'
import type { Job } from './lib/worker'

type Step = 'photo' | 'level' | 'print' | 'more'
const STEPS: [Step, Key][] = [['photo', 'stepPhoto'], ['level', 'stepLevel'], ['print', 'stepPrint']]
type Level = 'easy' | 'medium' | 'hard' | 'expert'
const LEVELS: Record<Level, { colors: number; detail: number }> = { easy: { colors: 10, detail: 3 }, medium: { colors: 18, detail: 5 }, hard: { colors: 24, detail: 7 }, expert: { colors: 36, detail: 9 } }
type Shape = 'free' | 'sheet' | 'square'

const WHOLE: Box = { x: 0, y: 0, w: 1, h: 1 }
/** Room in mm for the number of each zone, with `detail` from 1 to 10. Posters have more zones, and also bigger. */
const roomFor = (detail: number, wide: number, high: number) => 3.6 * 3.6 ** ((1 - detail) / 9) * Math.max(1, Math.sqrt(Math.max(wide, high) / 270))

function Slider(p: { label: string; value: number; min: number; max: number; step: number; show?: string; onChange: (v: number) => void }) {
  return (
    <label className="row">
      <span>{p.label}<b>{p.show}</b></span>
      <input type="range" min={p.min} max={p.max} step={p.step} value={p.value} onChange={(e) => p.onChange(+e.target.value)} />
    </label>
  )
}
function Seg<V extends string | number>(p: { label: string; value: V | null; options: [V, string][]; onChange: (v: V) => void }) {
  return (
    <div className="row" role="group" aria-label={p.label}>
      <span>{p.label}</span>
      <div className="seg">{p.options.map(([v, text]) => <button key={v} className={v === p.value ? 'on' : ''} aria-pressed={v === p.value} onClick={() => p.onChange(v)}>{text}</button>)}</div>
    </div>
  )
}

export default function App() {
  const { lang, setLang, t } = useI18n()
  const [step, setStep] = useState<Step>('photo')
  const [source, setSource] = useState<Source | null>(null)
  // null while they are being looked for
  const [faces, setFaces] = useState<Pt[][] | null>([])
  const [frame, setFrame] = useState(WHOLE)
  const [shape, setShape] = useState<Shape>('free')
  const [level, setLevel] = useState(LEVELS.medium)
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [brush, setBrush] = useState(0.06)
  const [marking, setMarking] = useState(false)
  const [print, setPrint] = useState<Print>({ paper: 'a4', across: 1 })
  const [withDone, setWithDone] = useState(true)
  const [view, setView] = useState<View | 'photo'>('lines')
  const [zoom, setZoom] = useState(false)
  const [made, setMade] = useState<{ from: object; painting: Painting } | null>(null)
  const [status, setStatus] = useState('')

  // ---------- from the photo to the painting ----------
  const { width: W, height: H } = source?.canvas ?? { width: 1, height: 1 }
  const box = useMemo(() => {
    const wide = frame.w * W > frame.h * H, r = room(print, wide, level.colors)
    return fit(frame, shape === 'square' ? 1 : shape === 'sheet' ? r.w / r.h : null, W / H)
  }, [frame, shape, print, level.colors, W, H])
  const ratio = (box.w * W) / (box.h * H), wide = widthFor(print, ratio, level.colors), high = wide / ratio
  const wanted = useMemo(() => source && faces && { source, faces, box, strokes, wide, colors: level.colors, room: roomFor(level.detail, wide, wide / ratio), pixels: wide * wide > 9e4 * ratio ? 1.8e6 : 1.2e6 }, [source, faces, box, strokes, wide, level, ratio])
  const busy = step !== 'photo' && !!source && made?.from !== wanted

  useEffect(() => {
    if (!busy || !wanted) return
    let worker: Worker | undefined
    // while a control moves, only the last value counts
    const wait = setTimeout(() => {
      const { box: b, source: s } = wanted, photo = cut(s, b, wanted.pixels), w = photo.width, h = photo.height
      const seen = wanted.faces.map((f) => f.map((p) => ({ x: ((p.x - b.x) / b.w) * w, y: ((p.y - b.y) / b.h) * h }))).filter((f) => f.some((p) => p.x > 0 && p.y > 0 && p.x < w && p.y < h))
      worker = new Worker(new URL('./lib/worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (e: MessageEvent<Painting>) => { setMade({ from: wanted, painting: e.data }); setStatus(''); worker!.terminate() }
      worker.onerror = () => setStatus(t('paintErr'))
      worker.postMessage({ photo: { width: w, height: h, data: photo.data }, wide: wanted.wide, colors: wanted.colors, room: wanted.room, faces: seen, marked: covered(wanted.strokes, b, w, h) } satisfies Job)
    }, 200)
    return () => { clearTimeout(wait); worker?.terminate() }
  }, [busy, wanted, t])

  const painting = made && source ? made.painting : null
  const svg = useMemo(() => painting && view !== 'photo' && toSvg(print.across === 1 ? single(painting, print, view) : poster(painting, print, view)), [painting, print, view])

  // ---------- changes ----------
  const go = (s: Step) => { setStep(s); setMarking(false); scrollTo(0, 0) }
  const open = async (f?: File) => {
    if (!f) return
    try {
      const s = await fromFile(f, 2600)
      setSource(s); setFrame(WHOLE); setStrokes([]); setMade(null); setStatus(''); setFaces(null); go('photo')
      // without them it works all the same, only with less detail there
      setFaces(await findFaces(s.canvas).catch(() => []))
    } catch { setStatus(t('readErr')) }
  }
  const save = async (type: 'pdf' | 'png' | 'svg') => {
    if (!painting) return
    setStatus(t('working'))
    try {
      if (type === 'pdf') await exportPdf(pages(painting, print, withDone), 'paintlets')
      else for (const v of withDone ? (['lines', 'done'] as const) : (['lines'] as const)) await (type === 'png' ? exportPng : exportSvg)(print.across === 1 ? single(painting, print, v) : whole(painting, v), v === 'done' ? 'paintlets-finished' : 'paintlets')
      track(`export_${type}`, { ...print, colors: painting.colors.length / 3, zones: painting.zones.length })
      setStatus('')
    } catch {
      setStatus(t('exportErr'))
    }
  }

  const next = STEPS[STEPS.findIndex(([s]) => s === step) + 1]
  const current = (Object.keys(LEVELS) as Level[]).find((k) => LEVELS[k].colors === level.colors && LEVELS[k].detail === level.detail) ?? null
  const cm = (mm: number) => (mm / 10).toLocaleString(lang, { maximumFractionDigits: 1 })
  const count = painting ? painting.colors.length / 3 : 0, ready = painting?.zones.filter((z) => z.done).length ?? 0
  const sheets = tiles({ w: wide, h: high }, print)
  const picker = (key: Key, primary: boolean) => <label className={primary ? 'btn primary' : 'btn'}>{t(key)}<input type="file" accept="image/*" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = '' }} /></label>

  return (
    <div className="app">
      <header>
        <strong className="logo"><img src="/logo.svg" alt="" width="30" height="30" />Paintlets</strong>
        <nav>{STEPS.map(([s, key]) => <button key={s} className={step === s ? 'on' : ''} aria-current={step === s ? 'step' : undefined} disabled={!source && s !== 'photo'} onClick={() => go(s)}>{t(key)}</button>)}</nav>
        <span className="spacer" />
        <button className={step === 'more' ? 'on' : ''} onClick={() => go('more')}>{t('moreTab')}</button>
        <select className="lang" aria-label={t('language')} value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
          {(Object.keys(LANGS) as Lang[]).map((l) => <option key={l} value={l}>{LANGS[l]}</option>)}
        </select>
      </header>

      {step === 'more' && <main className="others"><More here="paintlets" lang={lang} place="home" /></main>}
      <div className="body" hidden={step === 'more'}>
        <aside>
          {step === 'photo' && (
            <>
              <h1 className="hint">{t('tagline')}</h1>
              {source && picker('change', false)}
              {source && <Seg label={t('part')} value={shape} options={[['free', t('free')], ['sheet', t('fill')], ['square', t('square')]]} onChange={(s) => { setFrame(WHOLE); setShape(s) }} />}
              {source && <p className="hint">{t('cropHint')}</p>}
              {source && box.w * W * box.h * H < 2.5e5 && <p className="err">{t('fewPixels')}</p>}
              <p className="hint">{t('privacy')}</p>
            </>
          )}

          {step === 'level' && (
            <>
              <Seg label={t('level')} value={current} options={(Object.keys(LEVELS) as Level[]).map((k) => [k, t(k)])} onChange={(k) => setLevel(LEVELS[k])} />
              <Slider label={t('colors')} value={level.colors} min={4} max={40} step={1} show={String(level.colors)} onChange={(colors) => setLevel({ ...level, colors })} />
              <Slider label={t('detail')} value={level.detail} min={1} max={10} step={1} show={String(level.detail)} onChange={(detail) => setLevel({ ...level, detail })} />
              {painting && !busy && (
                <p className="hint">
                  {t('zones', { zones: painting.zones.length - ready, colors: count })}{' '}
                  {count < level.colors && t('fewColors', { n: count })}{' '}
                  {ready > 0 && t(ready === 1 ? 'readyOne' : 'ready', { n: ready })}
                </p>
              )}
              <fieldset>
                <legend>{t('more')}</legend>
                <p className="hint">{faces?.length ? t(faces.length === 1 ? 'faceOne' : 'faces', { n: faces.length }) : ''} {t('moreHint')}</p>
                <button className={marking ? 'on' : ''} aria-pressed={marking} onClick={() => { setMarking(!marking); scrollTo(0, 0) }}>{t('mark')}</button>
                <button disabled={!strokes.length} onClick={() => setStrokes(strokes.slice(0, -1))}>{t('undo')}</button>
                <button disabled={!strokes.length} onClick={() => setStrokes([])}>{t('clear')}</button>
                {marking && <Slider label={t('brush')} value={brush} min={0.01} max={0.2} step={0.005} onChange={setBrush} />}
              </fieldset>
            </>
          )}

          {step === 'print' && (
            <>
              <label className="row"><span>{t('paper')}</span>
                <select value={print.paper} onChange={(e) => setPrint({ ...print, paper: e.target.value as Paper })}>
                  {(Object.keys(PAPERS) as Paper[]).map((p) => <option key={p} value={p}>{t(p)}</option>)}
                </select>
              </label>
              <Seg label={t('size')} value={print.across} options={[[1, t('one')], [2, t('poster', { n: 2 })], [3, t('poster', { n: 3 })]]} onChange={(across) => setPrint({ ...print, across })} />
              <p className="hint">{t('measures', { w: cm(wide), h: cm(high) })} {print.across > 1 && t('glue', { n: sheets.cols * sheets.rows })}</p>
              <label className="check"><input type="checkbox" checked={withDone} onChange={(e) => setWithDone(e.target.checked)} />{t('withDone')}</label>
              <button className="primary" disabled={busy || !painting} onClick={() => void save('pdf')}>{t('pdf')}</button>
              <div className="btns">
                <button disabled={busy || !painting} onClick={() => void save('png')}>PNG</button>
                <button disabled={busy || !painting} onClick={() => void save('svg')}>SVG</button>
              </div>
              {print.across > 1 && <p className="hint">{t('shop')}</p>}
              <p className="hint">{t('tip')}</p>
            </>
          )}

          {status && <p className="busy" role="status">{status}</p>}
          {next && source && <button className="primary" onClick={() => go(next[0])}>{t('next')}: {t(next[1])} →</button>}
        </aside>

        <main className="work" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void open(e.dataTransfer.files[0]) }}>
          {!source ? (
            <div className="drop"><p>{t('drop')}</p>{picker('choose', true)}</div>
          ) : step === 'photo' ? (
            <Crop source={source} box={box} ratio={shape === 'free' ? null : ratio} label={t('part')} onChange={setFrame} />
          ) : marking ? (
            <><div className="bar"><p className="hint">{t('markHere')}</p><button className="primary" onClick={() => setMarking(false)}>{t('marked')}</button></div><Mark source={source} box={box} strokes={strokes} size={brush} label={t('mark')} onStroke={(s) => setStrokes([...strokes, s])} /></>
          ) : (
            <>
              <div className="bar">
                <div className="seg" role="group" aria-label={t('view')}>{(['lines', 'done', 'photo'] as const).map((v) => <button key={v} className={view === v ? 'on' : ''} aria-pressed={view === v} onClick={() => setView(v)}>{t(v)}</button>)}</div>
                <label className="check"><input type="checkbox" checked={zoom} onChange={(e) => setZoom(e.target.checked)} />{t('zoom')}</label>
              </div>
              {busy && <p className="busy" role="status">{t(faces ? 'painting' : 'looking')}</p>}
              {view === 'photo' ? <Mark source={source} box={box} strokes={strokes} size={brush} label={t('photo')} />
                : svg && <div className={`${busy ? 'paper waiting' : 'paper'}${zoom ? ' zoom' : ''}`} style={{ '--ratio': svgRatio(svg) } as React.CSSProperties}><div className="ink" dangerouslySetInnerHTML={{ __html: svg }} /></div>}
            </>
          )}
        </main>
      </div>
      <footer>
        <small><a href="https://ko-fi.com/marabunta" target="_blank" rel="noopener noreferrer"
          onClick={() => track('kofi_click', { project: 'paintlets', link_url: 'https://ko-fi.com/marabunta' })}>{t('kofiText')}</a> · <a href="https://marabunta-labs.vercel.app">Marabunta Labs</a> · <a href="/privacy.html">{t('privacyLink')}</a></small>
      </footer>
    </div>
  )
}

const svgRatio = (svg: string) => { const [, w, h] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg)!; return +w / +h }
