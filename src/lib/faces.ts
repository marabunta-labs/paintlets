import type { FaceLandmarker } from '@mediapipe/tasks-vision'
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'
import type { Pt } from './lines.ts'

let finder: Promise<FaceLandmarker> | null = null

/** The finder comes from this same site, only when there is a photo to look at. */
const load = () => (finder ??= import('@mediapipe/tasks-vision').then((m) => m.FaceLandmarker.createFromOptions({ wasmLoaderPath, wasmBinaryPath }, { baseOptions: { modelAssetPath: '/models/face_landmarker.task' }, runningMode: 'IMAGE', numFaces: 10 })))

/** The faces in a photo, with their points from 0 to 1. The finder only sees big faces, so it also looks at parts of the photo. */
export async function findFaces(photo: HTMLCanvasElement): Promise<Pt[][]> {
  const found: { x: number; y: number; size: number; face: Pt[] }[] = [], f = await load(), { width: W, height: H } = photo
  const c = document.createElement('canvas')
  // each time in smaller parts: how big, as a share of the photo, and how many from side to side
  for (const [side, count] of [[1, 1], [0.5, 3], [0.3, 5]]) {
    // with a face this big there is seldom anyone else
    if (found.some((a) => a.size > 0.35)) break
    const steps = Array.from({ length: count }, (_, i) => (count > 1 ? (i * (1 - side)) / (count - 1) : 0))
    for (const y of steps) for (const x of steps) {
      // so that the page does not freeze
      await new Promise((ok) => setTimeout(ok))
      const k = 640 / (Math.max(W, H) * side)
      c.width = Math.round(W * side * k); c.height = Math.round(H * side * k)
      c.getContext('2d')!.drawImage(photo, x * W, y * H, side * W, side * H, 0, 0, c.width, c.height)
      for (const l of f.detect(c).faceLandmarks) {
        const face = l.map((p) => ({ x: x + p.x * side, y: y + p.y * side })), xs = face.map((p) => p.x), ys = face.map((p) => p.y)
        const a = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, size: Math.max(...ys) - Math.min(...ys), face }
        // the same face seen before, in a bigger part, was seen better
        if (!found.some((b) => Math.hypot(a.x - b.x, a.y - b.y) < Math.max(a.size, b.size) * 0.5)) found.push(a)
      }
    }
  }
  return found.map((a) => a.face)
}
