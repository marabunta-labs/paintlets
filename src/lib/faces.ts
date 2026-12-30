import type { FaceLandmarker } from '@mediapipe/tasks-vision'
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'
import { keepBest, rounds, tilt, type Seen, type Tile } from './heads.ts'
import type { Pt } from './lines.ts'

let finder: Promise<FaceLandmarker> | null = null

/** The finder comes from this same site, only when there is a photo to look at. */
const load = () => (finder ??= import('@mediapipe/tasks-vision').then((m) => m.FaceLandmarker.createFromOptions({ wasmLoaderPath, wasmBinaryPath }, { baseOptions: { modelAssetPath: '/models/face_landmarker.task' }, runningMode: 'IMAGE', numFaces: 10 })))

/** The faces in a photo, with their points from 0 to 1. */
export async function findFaces(photo: HTMLCanvasElement): Promise<Pt[][]> {
  const f = await load(), { width: W, height: H } = photo
  const c = document.createElement('canvas'), g = (c.width = c.height = 512, c.getContext('2d')!)
  const look = (t: Tile) => {
    g.clearRect(0, 0, 512, 512)
    g.drawImage(photo, t.x, t.y, t.w, t.h, 0, 0, 512, 512)
    return f.detect(c).faceLandmarks
  }
  let found: Seen[] = []
  for (const [i, round] of rounds(W, H).entries()) {
    const before = found.length
    for (const t of round) {
      // so that the page does not freeze
      await new Promise((ok) => setTimeout(ok))
      for (const points of look(t)) found = keepBest(found, points, t, W, H)
    }
    // looking closer brought nobody new, or there is nobody
    if (found.length === before && (before || i === 2)) break
  }
  // once more with each face in the middle: near the edge of a square its points are less exact, and what is not seen again was not a face
  return found.flatMap((s) => {
    const side = s.size * 2.5, t = { x: s.x - side / 2, y: s.y - side / 2, w: side, h: side }
    const again = look(t).flatMap((points) => keepBest([], points, t, W, H)).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0]
    if (!again || Math.hypot(again.x - s.x, again.y - s.y) > s.size * 0.5) return []
    // a face from the side may come out lying down: then the first look was better
    return [(tilt(again) < tilt(s) + 0.4 ? again : s).points.map((p) => ({ x: p.x / W, y: p.y / H }))]
  })
}
