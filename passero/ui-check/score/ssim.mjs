// SSIM of two screenshots: grayscale, 4x area downscale, 11x11 Gaussian window (sigma 1.5), as in Wang et al. 2004.
import fs from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { PNG } = require('pngjs')

export const SCALE = 4
export const GRID = { cols: 4, rows: 3 }
const C1 = (0.01 * 255) ** 2
const C2 = (0.03 * 255) ** 2
const RADIUS = 5
const KERNEL = (() => {
  const k = []
  for (let i = -RADIUS; i <= RADIUS; i++) {
    k.push(Math.exp(-(i * i) / (2 * 1.5 * 1.5)))
  }
  const sum = k.reduce((a, b) => a + b, 0)
  return k.map((v) => v / sum)
})()

/** Reads a PNG into a downscaled grayscale image: { width, height (of the source), w, h, px }. */
export function loadGray(file) {
  const png = PNG.sync.read(fs.readFileSync(file))
  const w = Math.floor(png.width / SCALE)
  const h = Math.floor(png.height / SCALE)
  const px = new Float64Array(w * h)
  const d = png.data
  for (let y = 0; y < h * SCALE; y++) {
    for (let x = 0; x < w * SCALE; x++) {
      const i = (y * png.width + x) * 4
      px[Math.floor(y / SCALE) * w + Math.floor(x / SCALE)] +=
        0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
    }
  }
  for (let i = 0; i < px.length; i++) {
    px[i] /= SCALE * SCALE
  }
  return { width: png.width, height: png.height, w, h, px }
}

// Separable Gaussian filter, "valid" region: the output is (w - 2R) x (h - 2R).
function blur(src, w, h) {
  const ow = w - 2 * RADIUS
  const oh = h - 2 * RADIUS
  const tmp = new Float64Array(ow * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < ow; x++) {
      let s = 0
      for (let k = 0; k < KERNEL.length; k++) {
        s += KERNEL[k] * src[y * w + x + k]
      }
      tmp[y * ow + x] = s
    }
  }
  const out = new Float64Array(ow * oh)
  for (let y = 0; y < oh; y++) {
    for (let x = 0; x < ow; x++) {
      let s = 0
      for (let k = 0; k < KERNEL.length; k++) {
        s += KERNEL[k] * tmp[(y + k) * ow + x]
      }
      out[y * ow + x] = s
    }
  }
  return out
}

/** Whole-image SSIM and the mean SSIM of each tile of a cols x rows grid (tiles by window centre). */
export function ssim(a, b) {
  if (a.w !== b.w || a.h !== b.h) {
    throw new Error(`size differs: ${a.width}x${a.height} vs ${b.width}x${b.height}`)
  }
  const { w, h } = a
  const n = w * h
  const aa = new Float64Array(n)
  const bb = new Float64Array(n)
  const ab = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    aa[i] = a.px[i] * a.px[i]
    bb[i] = b.px[i] * b.px[i]
    ab[i] = a.px[i] * b.px[i]
  }
  const [m1, m2, s11, s22, s12] = [a.px, b.px, aa, bb, ab].map((x) => blur(x, w, h))
  const ow = w - 2 * RADIUS
  const oh = h - 2 * RADIUS
  const tileSum = new Float64Array(GRID.cols * GRID.rows)
  const tileN = new Float64Array(GRID.cols * GRID.rows)
  let total = 0
  for (let y = 0; y < oh; y++) {
    for (let x = 0; x < ow; x++) {
      const i = y * ow + x
      const mu1 = m1[i]
      const mu2 = m2[i]
      const v1 = s11[i] - mu1 * mu1
      const v2 = s22[i] - mu2 * mu2
      const cov = s12[i] - mu1 * mu2
      const v =
        ((2 * mu1 * mu2 + C1) * (2 * cov + C2)) / ((mu1 * mu1 + mu2 * mu2 + C1) * (v1 + v2 + C2))
      total += v
      const col = Math.min(GRID.cols - 1, Math.floor(((x + RADIUS) * GRID.cols) / w))
      const row = Math.min(GRID.rows - 1, Math.floor(((y + RADIUS) * GRID.rows) / h))
      tileSum[row * GRID.cols + col] += v
      tileN[row * GRID.cols + col] += 1
    }
  }
  const tiles = Array.from(tileSum, (s, i) => ({
    col: i % GRID.cols,
    row: Math.floor(i / GRID.cols),
    ssim: s / tileN[i]
  }))
  const worst = tiles.reduce((m, t) => (t.ssim < m.ssim ? t : m))
  return { whole: total / (ow * oh), worst, tiles }
}
