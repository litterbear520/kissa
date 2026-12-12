import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { encodeIcns } from '../../rebrand/images.mjs'
import { appIconName } from '../../rebrand/rules.mjs'
import { asarFiles, checkCarriesIcon, checkIcnsIsKit, checkNoOrcaIcons, iconFile, largestIcoFrame, launchUntil } from './lib.mjs'

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const scratch = mkdtempSync(join(tmpdir(), 'passero-blackbox-'))
after(() => rmSync(scratch, { recursive: true, force: true }))

function recorder() {
  const results = []
  return { results, ok: (what, condition, expected, found) => results.push({ what, condition, found }) }
}

// The asar layout: a size pickle, a header pickle holding the JSON index, then the file bytes.
function asar(files) {
  let offset = 0
  const index = { files: {} }
  for (const [path, bytes] of Object.entries(files)) {
    const parts = path.split('/')
    let node = index
    for (const dir of parts.slice(0, -1)) node = node.files[dir] ??= { files: {} }
    node.files[parts.at(-1)] = { size: bytes.length, offset: String(offset) }
    offset += bytes.length
  }
  const json = Buffer.from(JSON.stringify(index))
  const padded = Math.ceil(json.length / 4) * 4
  const head = Buffer.alloc(16 + padded)
  head.writeUInt32LE(4, 0)
  head.writeUInt32LE(8 + padded, 4)
  head.writeUInt32LE(4 + padded, 8)
  head.writeUInt32LE(json.length, 12)
  json.copy(head, 16)
  return Buffer.concat([head, ...Object.values(files)])
}

test('asar files are read with their bytes', () => {
  const file = join(scratch, 'read.asar')
  writeFileSync(file, asar({ 'a/b.txt': Buffer.from('bee'), 'c.svg': Buffer.from('<svg/>') }))
  assert.deepEqual([...asarFiles(file)].map(([path, bytes]) => [path, bytes.toString()]), [['a/b.txt', 'bee'], ['c.svg', '<svg/>']])
})

test('an Orca icon on disk or inside app.asar fails the package check', () => {
  const pkg = join(scratch, 'orca-icons')
  mkdirSync(join(pkg, 'resources'), { recursive: true })
  copyFileSync(join(REPO, 'resources/icon.png'), join(pkg, 'resources/icon.png'))
  const logo = readFileSync(join(REPO, 'resources/logo.svg'))
  writeFileSync(join(pkg, 'resources/app.asar'), asar({ 'out/renderer/assets/logo-1a2b.svg': logo }))
  const checks = recorder()

  checkNoOrcaIcons(checks, pkg)

  assert.equal(checks.results[0].condition, false)
  assert.match(checks.results[0].found, /resources\/icon\.png is Orca's resources\/icon\.png/)
  assert.match(checks.results[0].found, /app\.asar\/out\/renderer\/assets\/logo-1a2b\.svg is Orca's resources\/logo\.svg/)
})

test('a package with only other images passes', () => {
  const pkg = join(scratch, 'kit-icons')
  mkdirSync(pkg, { recursive: true })
  writeFileSync(join(pkg, 'icon.png'), iconFile(appIconName(16)))
  const checks = recorder()
  checkNoOrcaIcons(checks, pkg)
  assert.equal(checks.results[0].condition, true, checks.results[0].found)
})

test('the largest ico frame is the 256 px one', () => {
  assert.equal(largestIcoFrame(iconFile('passero.ico')).readUInt32BE(16), 256)
})

test('a package carries a kit icon when a PNG inside it, app.asar included, has the same pixels', () => {
  const pkg = join(scratch, 'carries')
  mkdirSync(join(pkg, 'resources'), { recursive: true })
  writeFileSync(join(pkg, 'resources/app.asar'), asar({ 'out/main/chunks/icon-1a2b.png': iconFile(appIconName(256)) }))
  const checks = recorder()

  checkCarriesIcon(checks, pkg, appIconName(256))
  checkCarriesIcon(checks, pkg, appIconName(32))

  assert.equal(checks.results[0].condition, true, checks.results[0].found)
  assert.equal(checks.results[1].condition, false)
  assert.equal(checks.results[1].found, 'no PNG of its size')
})

test('a package with Orca\'s icon at the same size does not carry the kit icon', () => {
  const pkg = join(scratch, 'orca-same-size')
  mkdirSync(pkg, { recursive: true })
  copyFileSync(join(REPO, 'resources/icon.png'), join(pkg, 'icon.png'))
  const checks = recorder()
  checkCarriesIcon(checks, pkg, appIconName(256))
  assert.equal(checks.results[0].condition, false)
  assert.match(checks.results[0].found, /closest is icon\.png, off by \d+/)
})

test('the icns check passes the kit icns and fails Orca\'s', () => {
  const checks = recorder()
  checkIcnsIsKit(checks, encodeIcns((size) => iconFile(appIconName(size))))
  checkIcnsIsKit(checks, readFileSync(join(REPO, 'resources/build/icon.icns')))
  checkIcnsIsKit(checks, encodeIcns((size) => iconFile(appIconName(size === 1024 ? 512 : size))))
  assert.equal(checks.results[0].condition, true, checks.results[0].found)
  assert.equal(checks.results[1].condition, false)
  assert.equal(checks.results[2].condition, false, 'a 512 frame where the 1024 one belongs')
})

async function fakeLaunch(name, afterReady) {
  const dir = join(scratch, name)
  mkdirSync(dir, { recursive: true })
  const ready = join(dir, 'data')
  const app = `require('node:fs').mkdirSync(${JSON.stringify(ready)}); ${afterReady}`
  return launchUntil({ command: process.execPath, args: ['-e', app], readyPaths: [ready], settleMs: 2500, timeoutMs: 10_000, logDir: dir })
}

test('a launch that makes its data folder and then crashes reports its own exit', async () => {
  const launch = await fakeLaunch('crashes', 'setTimeout(() => process.exit(42), 1000)')
  assert.notEqual(launch.ready, null)
  assert.equal(launch.exited?.code, 42)
})

test('a launch still running when the check stops it reports no exit of its own', async () => {
  const launch = await fakeLaunch('keeps-running', 'setInterval(() => {}, 1000)')
  assert.notEqual(launch.ready, null)
  assert.equal(launch.exited, null)
})

