/** OKLab, where the distance between two colours is close to how different they look, with its lightness corrected: as it is, it tells apart blacks that nobody would. */
export type Lab = [number, number, number]

const linear = Float32Array.from({ length: 256 }, (_, i) => (i <= 10 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4))
const gamma = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)))

const K1 = 0.206, K2 = 0.03, K3 = (1 + K1) / (1 + K2)
const seen = (L: number) => 0.5 * (K3 * L - K1 + Math.sqrt((K3 * L - K1) ** 2 + 4 * K2 * K3 * L))
const unseen = (L: number) => (L * (L + K1)) / (K3 * (L + K2))

/** The colours of a photo, three numbers for each pixel. */
export function toLab(data: Uint8ClampedArray | Uint8Array): Float32Array {
  const out = new Float32Array((data.length / 4) * 3)
  for (let i = 0, o = 0; i < data.length; i += 4, o += 3) {
    const r = linear[data[i]], g = linear[data[i + 1]], b = linear[data[i + 2]]
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    out[o] = seen(0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s)
    out[o + 1] = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
    out[o + 2] = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  }
  return out
}

export function toHex([light, a, b]: Lab) {
  const L = unseen(light)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return '#' + [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => gamma(v).toString(16).padStart(2, '0')).join('')
}

/** Hue counts for more than lightness: without it, lips and eyes end up the colour of the skin around them. */
const HUE = 2
export const far = (a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number) => (a[i] - b[j]) ** 2 + HUE * ((a[i + 1] - b[j + 1]) ** 2 + (a[i + 2] - b[j + 2]) ** 2)
