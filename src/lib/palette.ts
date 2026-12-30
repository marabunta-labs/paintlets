import { far, type Lab } from './color.ts'

/** Colours nearer than this (squared) look the same once painted. */
const ALIKE = 0.04 ** 2

/** Up to `n` colours that tell the picture best. `weight` says how much each pixel matters. */
export function choose(lab: Float32Array, weight: Float32Array, n: number): Float32Array {
  // pixels are gathered in small boxes, to work with a few thousand colours
  const boxes = new Map<number, [number, number, number, number]>(), box = (v: number) => Math.round(v / 0.018) + 64
  for (let p = 0; p < weight.length; p++) {
    const i = p * 3, key = (box(lab[i]) << 16) | (box(lab[i + 1]) << 8) | box(lab[i + 2]), k = weight[p]
    const b = boxes.get(key)
    if (b) { b[0] += lab[i] * k; b[1] += lab[i + 1] * k; b[2] += lab[i + 2] * k; b[3] += k } else boxes.set(key, [lab[i] * k, lab[i + 1] * k, lab[i + 2] * k, k])
  }
  const list = [...boxes.values()], m = list.length, at = new Float32Array(m * 3), mass = new Float32Array(m)
  // large even areas (sky, walls) do not take all the colours
  list.forEach(([L, a, b, k], j) => { at.set([L / k, a / k, b / k], j * 3); mass[j] = k ** 0.6 })

  // each new colour starts where the ones there are do worst, unless they are close enough already
  let colors: number[] = [...at.subarray(0, 3)]
  const grow = () => {
    while (colors.length < n * 3) {
      let best = -1, top = 0
      for (let j = 0; j < m; j++) { const gap = far(at, j * 3, colors, nearest(at, j * 3, colors) * 3); if (gap > ALIKE && gap * mass[j] > top) { top = gap * mass[j]; best = j } }
      if (best < 0) return
      colors.push(...at.subarray(best * 3, best * 3 + 3))
    }
  }
  const improve = () => {
    const sums = new Float64Array((colors.length / 3) * 4)
    for (let j = 0; j < m; j++) {
      const k = nearest(at, j * 3, colors) * 4
      for (let c = 0; c < 3; c++) sums[k + c] += at[j * 3 + c] * mass[j]
      sums[k + 3] += mass[j]
    }
    colors = colors.map((v, i) => { const k = Math.floor(i / 3) * 4; return sums[k + 3] ? sums[k + (i % 3)] / sums[k + 3] : v })
  }
  // two that nobody would tell apart leave room for another one
  const drop = () => {
    for (let a = 0; a < colors.length; a += 3) for (let b = a + 3; b < colors.length;) if (far(colors, a, colors, b) < ALIKE) colors.splice(b, 3); else b += 3
  }
  for (let round = 0; round < 4; round++) { grow(); for (let t = 0; t < 8; t++) improve(); drop() }
  return Float32Array.from(colors)
}

export function nearest(lab: ArrayLike<number>, i: number, colors: ArrayLike<number>) {
  let best = 0, min = Infinity
  for (let k = 0; k * 3 < colors.length; k++) {
    const d = far(lab, i, colors, k * 3)
    if (d < min) { min = d; best = k }
  }
  return best
}

export const labOf = (colors: ArrayLike<number>, k: number): Lab => [colors[k * 3], colors[k * 3 + 1], colors[k * 3 + 2]]
