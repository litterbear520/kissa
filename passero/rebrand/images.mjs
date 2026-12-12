// The rebrand runs before `pnpm install`, so these helpers use Node's own zlib and no image package.
import { createHash } from 'node:crypto'
import { inflateSync } from 'node:zlib'

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }

/** Text files hash with LF endings, so a Windows checkout with CRLF matches the upstream hash. */
export function sha256(buffer, path = '') {
  const bytes = /\.svg$/i.test(path) ? Buffer.from(buffer.toString('utf8').replaceAll('\r\n', '\n')) : buffer
  return createHash('sha256').update(bytes).digest('hex')
}

/** Decodes a non-interlaced 8- or 16-bit PNG (grey, RGB, palette, grey+alpha, RGBA) to 8-bit RGBA. */
export function decodePng(buffer) {
  if (!buffer.subarray(0, 8).equals(PNG_SIGNATURE)) throw new Error('not a PNG file')
  let header = null
  let palette = null
  let transparency = null
  const idat = []
  for (let at = 8; at < buffer.length; ) {
    const length = buffer.readUInt32BE(at)
    const type = buffer.toString('latin1', at + 4, at + 8)
    const data = buffer.subarray(at + 8, at + 8 + length)
    if (type === 'IHDR') {
      header = {
        width: data.readUInt32BE(0),
        height: data.readUInt32BE(4),
        depth: data[8],
        colorType: data[9],
        interlace: data[12]
      }
    } else if (type === 'PLTE') palette = data
    else if (type === 'tRNS') transparency = data
    else if (type === 'IDAT') idat.push(data)
    else if (type === 'IEND') break
    at += 12 + length
  }
  const { width, height, depth, colorType, interlace } = header ?? {}
  const channels = CHANNELS[colorType]
  if (!header || channels === undefined) throw new Error('PNG has no usable header')
  if (interlace !== 0) throw new Error('interlaced PNG is not supported; save it without interlacing')
  if (!(depth === 8 || (depth === 16 && colorType !== 3))) {
    throw new Error(`PNG bit depth ${depth} is not supported; save it as 8-bit`)
  }
  const bytesPerPixel = (channels * depth) / 8
  const stride = width * bytesPerPixel
  const raw = inflateSync(Buffer.concat(idat))
  const pixels = Buffer.alloc(stride * height)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))
    const out = pixels.subarray(y * stride, (y + 1) * stride)
    const up = y > 0 ? pixels.subarray((y - 1) * stride, y * stride) : Buffer.alloc(stride)
    for (let x = 0; x < stride; x++) {
      const a = x >= bytesPerPixel ? out[x - bytesPerPixel] : 0
      const b = up[x]
      const c = x >= bytesPerPixel ? up[x - bytesPerPixel] : 0
      let predictor = 0
      if (filter === 1) predictor = a
      else if (filter === 2) predictor = b
      else if (filter === 3) predictor = (a + b) >> 1
      else if (filter === 4) {
        const p = a + b - c
        const pa = Math.abs(p - a)
        const pb = Math.abs(p - b)
        const pc = Math.abs(p - c)
        predictor = pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      }
      out[x] = (line[x] + predictor) & 0xff
    }
  }
  const data = Buffer.alloc(width * height * 4)
  const sample = (i) => (depth === 16 ? pixels[i * 2] : pixels[i])
  for (let p = 0; p < width * height; p++) {
    const o = p * 4
    if (colorType === 3) {
      const index = pixels[p]
      palette.copy(data, o, index * 3, index * 3 + 3)
      data[o + 3] = transparency && index < transparency.length ? transparency[index] : 255
      continue
    }
    const s = p * channels
    const grey = channels <= 2
    data[o] = sample(s)
    data[o + 1] = grey ? sample(s) : sample(s + 1)
    data[o + 2] = grey ? sample(s) : sample(s + 2)
    data[o + 3] = channels === 2 ? sample(s + 1) : channels === 4 ? sample(s + 3) : 255
  }
  return { width, height, data }
}

// PNG-backed icns entries: type and pixel size (the @2x types hold the doubled size).
export const ICNS_TYPES = [
  ['icp4', 16],
  ['icp5', 32],
  ['icp6', 64],
  ['ic07', 128],
  ['ic08', 256],
  ['ic09', 512],
  ['ic10', 1024],
  ['ic11', 32],
  ['ic12', 64],
  ['ic13', 256],
  ['ic14', 512]
]

/** An .icns made of finished PNG files: `png(size)` returns the file for that pixel size. */
export function encodeIcns(png) {
  const entries = ICNS_TYPES.map(([type, size]) => {
    const bytes = png(size)
    const head = Buffer.alloc(8)
    head.write(type, 0, 'latin1')
    head.writeUInt32BE(bytes.length + 8, 4)
    return Buffer.concat([head, bytes])
  })
  const head = Buffer.alloc(8)
  head.write('icns', 0, 'latin1')
  head.writeUInt32BE(8 + entries.reduce((sum, entry) => sum + entry.length, 0), 4)
  return Buffer.concat([head, ...entries])
}

/** The entries of an .icns file, as [type, bytes]. */
export function icnsEntries(icns) {
  const entries = []
  for (let at = 8; at < icns.length; at += icns.readUInt32BE(at + 4)) {
    entries.push([icns.toString('latin1', at, at + 4), icns.subarray(at + 8, at + icns.readUInt32BE(at + 4))])
  }
  return entries
}

/** The largest difference in any one channel between two decoded images; Infinity when their sizes differ. */
export function maxChannelDiff(a, b) {
  if (a.width !== b.width || a.height !== b.height) return Infinity
  let max = 0
  for (let i = 0; i < a.data.length; i++) max = Math.max(max, Math.abs(a.data[i] - b.data[i]))
  return max
}

const UPSTREAM_LOGO_HEIGHT = 202.66667

export function svgBox(svg) {
  const root = /<svg\b[^>]*>/i.exec(svg)?.[0]
  if (!root) throw new Error('mark.svg has no <svg> element')
  const attribute = (name) => new RegExp(`\\s${name}\\s*=\\s*["']([^"']+)["']`, 'i').exec(root)?.[1]
  const viewBox = attribute('viewBox')?.trim().split(/[\s,]+/).map(Number)
  if (viewBox?.length === 4 && viewBox.every(Number.isFinite)) return { width: viewBox[2], height: viewBox[3] }
  const width = parseFloat(attribute('width'))
  const height = parseFloat(attribute('height'))
  if (width > 0 && height > 0) return { width, height }
  throw new Error('mark.svg needs a viewBox or a width and height')
}

/**
 * Upstream's logo.svg is a white mark the app inverts on light themes. The mark keeps its vector
 * shapes; a filter paints whatever it draws white, whatever colour the source uses.
 */
export function whiteMarkSvg(svg) {
  const { width, height } = svgBox(svg)
  // Upstream's file is 202.67 px tall; places that do not size the logo show it at that height.
  const scale = UPSTREAM_LOGO_HEIGHT / height
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${+(width * scale).toFixed(3)}" height="${UPSTREAM_LOGO_HEIGHT}" viewBox="0 0 ${width} ${height}">` +
    '<filter id="passero-white"><feFlood flood-color="#fff"/><feComposite in2="SourceAlpha" operator="in"/></filter>' +
    `<image width="${width}" height="${height}" filter="url(#passero-white)" ` +
    `href="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}"/></svg>\n`
  )
}
