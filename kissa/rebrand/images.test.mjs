import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'
import { decodePng, encodeIcns, ICNS_TYPES, icnsEntries, maxChannelDiff, sha256, svgBox, whiteMarkSvg } from './images.mjs'
import { appIconName, ICON_DIR } from './rules.mjs'

const kit = (name) => readFileSync(join(fileURLToPath(new URL('../../', import.meta.url)), ICON_DIR, name))

// An 8-bit palette PNG with a transparent index, written by hand: palette files are common output of
// image optimisers.
function palettePng() {
  const chunk = (type, data) => {
    const head = Buffer.alloc(8)
    head.writeUInt32BE(data.length, 0)
    head.write(type, 4, 'latin1')
    return Buffer.concat([head, data, Buffer.alloc(4)])
  }
  const header = Buffer.from([0, 0, 0, 2, 0, 0, 0, 1, 8, 3, 0, 0, 0])
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('PLTE', Buffer.from([255, 0, 0, 0, 0, 255])),
    chunk('tRNS', Buffer.from([255, 0])),
    chunk('IDAT', deflateSync(Buffer.from([0, 0, 1]))),
    chunk('IEND', Buffer.alloc(0))
  ])
}

test('a kit PNG decodes to RGBA with transparent corners', () => {
  const icon = decodePng(kit(appIconName(16)))
  assert.deepEqual([icon.width, icon.height, icon.data.length], [16, 16, 16 * 16 * 4])
  assert.equal(icon.data[3], 0)
})

test('palette PNGs decode with their transparency', () => {
  const image = decodePng(palettePng())
  assert.deepEqual([...image.data], [255, 0, 0, 255, 0, 0, 255, 0])
})

test('icns holds each finished PNG unchanged, and its entries read back by type', () => {
  const icns = encodeIcns((size) => kit(appIconName(size)))
  assert.equal(icns.toString('latin1', 0, 4), 'icns')
  assert.equal(icns.readUInt32BE(4), icns.length)
  const entries = icnsEntries(icns)
  assert.deepEqual(entries.map(([type]) => type), ICNS_TYPES.map(([type]) => type))
  for (const [type, bytes] of entries) assert.deepEqual(bytes, kit(appIconName(new Map(ICNS_TYPES).get(type))))
})

test('channel difference is the largest per-channel gap, and Infinity for different sizes', () => {
  const a = { width: 1, height: 1, data: Buffer.from([10, 20, 30, 40]) }
  assert.equal(maxChannelDiff(a, { width: 1, height: 1, data: Buffer.from([12, 20, 25, 40]) }), 5)
  assert.equal(maxChannelDiff(a, a), 0)
  assert.equal(maxChannelDiff(a, { width: 2, height: 1, data: Buffer.alloc(8) }), Infinity)
})

test('the white logo keeps the mark as vector at upstream logo height', () => {
  const mark = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200"><circle cx="100" cy="100" r="90"/></svg>'
  const logo = whiteMarkSvg(mark)
  assert.match(logo, /^<svg [^>]*width="304" height="202.66667" viewBox="0 0 300 200">/)
  assert.match(logo, /<feFlood flood-color="#fff"\/>/)
  assert.equal(Buffer.from(/base64,([^"]+)"/.exec(logo)[1], 'base64').toString(), mark)
})

test('svg size comes from viewBox, else width and height', () => {
  assert.deepEqual(svgBox('<svg width="40px" height="20">'), { width: 40, height: 20 })
  assert.deepEqual(svgBox("<svg viewBox='0,0,8,4' width='1'>"), { width: 8, height: 4 })
  assert.throws(() => svgBox('<svg>'), /viewBox/)
})

test('svg hashes ignore CRLF line endings, binary files do not', () => {
  assert.equal(sha256(Buffer.from('a\r\nb'), 'x.svg'), sha256(Buffer.from('a\nb'), 'x.svg'))
  assert.notEqual(sha256(Buffer.from('a\r\nb'), 'x.png'), sha256(Buffer.from('a\nb'), 'x.png'))
})
