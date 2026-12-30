import { faceDetail } from './face.ts'
import type { Pt } from './lines.ts'
import { paint, type Photo } from './painting.ts'

/** `faces` in pixels of the photo, and `marked` how much each pixel has been marked by the user, from 0 to 255. */
export type Job = { photo: Photo; wide: number; colors: number; room: number; faces: Pt[][]; marked: Uint8Array | null }

/** Marked places keep what matters even if no number fits. */
const MARKED = 1.5

onmessage = ({ data: j }: MessageEvent<Job>) => {
  const { width: w, height: h } = j.photo, fine = faceDetail(j.faces, w, h, j.wide)
  if (j.marked) for (let p = 0; p < fine.length; p++) fine[p] = Math.max(fine[p], (j.marked[p] / 255) * MARKED)
  // without faces or marks, colours are chosen by what is lost when simplifying
  const known = j.faces.length || j.marked
  postMessage(paint(j.photo, { wide: j.wide, colors: j.colors, room: j.room, fine: known ? fine : undefined, auto: 0.06 }))
}
