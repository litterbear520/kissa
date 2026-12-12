import { spawn, spawnSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join, relative } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { decodePng, ICNS_TYPES, icnsEntries, maxChannelDiff, sha256 } from '../../rebrand/images.mjs'
import { appIconName, FILES, ICON_DIR, RETIRED_FILES } from '../../rebrand/rules.mjs'

export class Checks {
  #failures = 0

  pass(what) {
    console.log(`PASS ${what}`)
  }

  fail(what, expected, found) {
    this.#failures += 1
    console.log(`FAIL ${what}\n  expected: ${expected}\n  found:    ${found}`)
  }

  ok(what, condition, expected, found) {
    if (condition) {
      this.pass(what)
    } else {
      this.fail(what, expected, found)
    }
  }

  equal(what, expected, found) {
    this.ok(what, found === expected, JSON.stringify(expected), JSON.stringify(found))
  }

  finish(title) {
    console.log(this.#failures === 0 ? `${title}: all checks passed` : `${title}: ${this.#failures} check(s) failed`)
    process.exitCode = this.#failures === 0 ? 0 : 1
  }
}

export function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', timeout: 60_000, ...options })
  return {
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: `${result.stderr ?? ''}${result.error ? `\n${result.error.message}` : ''}`
  }
}

export function onlyFile(dir, pattern) {
  const matches = readdirSync(dir).filter((name) => pattern.test(name))
  if (matches.length !== 1) {
    throw new Error(`expected one file matching ${pattern} in ${dir}, found: ${matches.join(', ') || 'none'}`)
  }
  return join(dir, matches[0])
}

export function readKeyValues(file) {
  const values = {}
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = /^([\w-]+):\s*(.*)$/.exec(line)
    if (match) {
      values[match[1]] = match[2].trim().replace(/^'(.*)'$|^"(.*)"$/, '$1$2')
    }
  }
  return values
}

export function expectedVersion() {
  const version = process.env.PASSERO_VERSION
  if (!version) {
    throw new Error('Set PASSERO_VERSION to the version this build was given')
  }
  return version
}

// Windows is left alone: Electron reads %APPDATA% from the shell's known folders, not the
// environment, so the Windows check runs on the runner's own (fresh) profile instead.
export function makeTempHome() {
  const root = mkdtempSync(join(tmpdir(), 'passero-home-'))
  const env = { HOME: root }
  if (process.platform === 'linux') {
    Object.assign(env, {
      XDG_CONFIG_HOME: join(root, '.config'),
      XDG_DATA_HOME: join(root, '.local', 'share'),
      XDG_STATE_HOME: join(root, '.local', 'state'),
      XDG_CACHE_HOME: join(root, '.cache')
    })
  }
  if (process.platform === 'darwin') {
    // CoreFoundation reads the home folder from this variable rather than HOME.
    env.CFFIXED_USER_HOME = root
  }
  for (const dir of Object.values(env)) {
    mkdirSync(dir, { recursive: true })
  }
  return { root, env }
}

export function entries(dir) {
  return existsSync(dir) ? readdirSync(dir).sort() : null
}

export async function launchUntil({ command, args = [], env, readyPaths, timeoutMs = 120_000, settleMs = 10_000, logDir }) {
  const log = join(logDir, 'launch.log')
  const out = openSync(log, 'a')
  const child = spawn(command, args, {
    env: { ...process.env, ORCA_BACKGROUND_LAUNCH: '1', ...env },
    stdio: ['ignore', out, out],
    detached: process.platform !== 'win32'
  })
  let exited = null
  child.on('exit', (code, signal) => {
    exited = { code, signal }
  })
  child.on('error', (error) => {
    exited = { error: error.message }
  })
  const deadline = Date.now() + timeoutMs
  let ready = null
  while (!ready && !exited && Date.now() < deadline) {
    ready = readyPaths.find((path) => existsSync(path)) ?? null
    await sleep(500)
  }
  if (ready && !exited) {
    await sleep(settleMs)
  }
  await stopTree(child)
  const tail = readFileSync(log, 'utf8').split('\n').slice(-40).join('\n')
  return { ready, exited, log: tail }
}

async function stopTree(child) {
  if (child.pid === undefined) {
    return
  }
  const alive = () => child.exitCode === null && child.signalCode === null
  if (process.platform === 'win32') {
    run('taskkill', ['/PID', String(child.pid), '/T'])
    for (let i = 0; i < 30 && alive(); i += 1) {
      await sleep(500)
    }
    run('taskkill', ['/PID', String(child.pid), '/T', '/F'])
    return
  }
  try {
    process.kill(-child.pid, 'SIGTERM')
  } catch {}
  for (let i = 0; i < 30 && alive(); i += 1) {
    await sleep(500)
  }
  try {
    process.kill(-child.pid, 'SIGKILL')
  } catch {}
}

export function killProcessesUnder(dir) {
  if (process.platform === 'win32') {
    powershell(
      `Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith(${psString(dir)}, [StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`
    )
    return
  }
  const listing = run('ps', ['-eo', 'pid=,args='])
  for (const line of listing.stdout.split('\n')) {
    const match = /^\s*(\d+)\s+(.*)$/.exec(line)
    if (match && match[2].includes(dir) && Number(match[1]) !== process.pid) {
      try {
        process.kill(Number(match[1]), 'SIGKILL')
      } catch {}
    }
  }
}

export function psString(value) {
  return `'${value.replaceAll("'", "''")}'`
}

export function powershell(script) {
  return run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { timeout: 120_000 })
}

export function snapshotTree(dir) {
  if (!existsSync(dir)) {
    return null
  }
  const snapshot = new Map()
  const walk = (path) => {
    for (const name of readdirSync(path)) {
      const child = join(path, name)
      const stat = lstatSync(child)
      snapshot.set(relative(dir, child), stat.isDirectory() ? 'dir' : `${stat.size} bytes, mtime ${stat.mtimeMs}`)
      if (stat.isDirectory()) {
        walk(child)
      }
    }
  }
  walk(dir)
  return snapshot
}

export function diffSnapshots(before, after) {
  if (before === null || after === null) {
    return before === after ? [] : [`folder ${before === null ? 'appeared' : 'disappeared'}`]
  }
  const changes = []
  for (const [path, state] of before) {
    if (!after.has(path)) {
      changes.push(`removed ${path}`)
    } else if (after.get(path) !== state) {
      changes.push(`changed ${path}: ${state} -> ${after.get(path)}`)
    }
  }
  for (const path of after.keys()) {
    if (!before.has(path)) {
      changes.push(`added ${path}`)
    }
  }
  return changes
}

export function checkOrcaHomeUntouched(checks, home, UPSTREAM) {
  const found = entries(join(home, UPSTREAM.homeDirName))
  checks.ok(
    `~/${UPSTREAM.homeDirName} holds nothing but agent-hooks/ (${home})`,
    found === null || found.every((name) => name === 'agent-hooks'),
    'missing, or only agent-hooks',
    found === null ? 'missing' : found.join(', ')
  )
}

const IMAGE_EXTENSIONS = new Set(['.png', '.icns', '.ico', '.svg', '.webp'])

/** Every file inside an asar archive, as [path, bytes]. */
export function* asarFiles(file) {
  const archive = readFileSync(file)
  const headerSize = archive.readUInt32LE(4)
  const header = JSON.parse(archive.toString('utf8', 16, 16 + archive.readUInt32LE(12)))
  const walk = function* (node, prefix) {
    for (const [name, entry] of Object.entries(node.files ?? {})) {
      const path = prefix ? `${prefix}/${name}` : name
      if (entry.files) yield* walk(entry, path)
      else if (!entry.unpacked && !entry.link && entry.offset !== undefined) {
        const start = 8 + headerSize + Number(entry.offset)
        yield [path, archive.subarray(start, start + entry.size)]
      }
    }
  }
  yield* walk(header, '')
}

/** Every image in the package, app.asar included, as [path, bytes]. */
export function* packageImages(dir) {
  const isImage = (name) => IMAGE_EXTENSIONS.has(extname(name).toLowerCase())
  const walk = function* (current) {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name)
      if (entry.isDirectory()) yield* walk(path)
      else if (entry.isFile() && entry.name.endsWith('.asar')) {
        for (const [inner, bytes] of asarFiles(path)) if (isImage(inner)) yield [`${relative(dir, path)}/${inner}`, bytes]
      } else if (entry.isFile() && isImage(entry.name)) yield [relative(dir, path), readFileSync(path)]
    }
  }
  yield* walk(dir)
}

/** Fails when any image in the package is byte for byte one of Orca's icons. */
export function checkNoOrcaIcons(checks, dir) {
  const orca = new Map([...FILES, ...RETIRED_FILES].map((entry) => [entry.upstream, entry.target]))
  const hits = []
  let seen = 0
  for (const [path, bytes] of packageImages(dir)) {
    seen++
    const match = orca.get(sha256(bytes, path))
    if (match) hits.push(`${path} is Orca's ${match}`)
  }
  checks.ok(`no Orca icon among the package's ${seen} images`, seen > 0 && hits.length === 0, 'none', hits.join('\n  ') || 'no images found')
}

const REPO = fileURLToPath(new URL('../../../', import.meta.url))
export const iconFile = (name) => readFileSync(join(REPO, ICON_DIR, name))

// The kit's pixels may differ this much per channel after a tool re-encodes a PNG.
const MAX_CHANNEL_DIFF = 2
const pngSize = (bytes) => (bytes.length > 24 ? [bytes.readUInt32BE(16), bytes.readUInt32BE(20)] : [0, 0])

/** Passes when some PNG in the package has the pixels of the kit's PNG `name`. */
export function checkCarriesIcon(checks, dir, name) {
  const want = decodePng(iconFile(name))
  let best = { diff: Infinity, path: 'no PNG of its size' }
  for (const [path, bytes] of packageImages(dir)) {
    const [width, height] = pngSize(bytes)
    if (extname(path).toLowerCase() !== '.png' || width !== want.width || height !== want.height) continue
    const diff = maxChannelDiff(want, decodePng(bytes))
    if (diff < best.diff) best = { diff, path }
  }
  checks.ok(
    `package carries ${ICON_DIR}/${name}`,
    best.diff <= MAX_CHANNEL_DIFF,
    `a PNG within ${MAX_CHANNEL_DIFF} of it in every channel`,
    best.diff === Infinity ? best.path : `closest is ${best.path}, off by ${best.diff}`
  )
}

/** Each size in the app's .icns has the pixels of the kit's app icon PNG of that size. */
export function checkIcnsIsKit(checks, icns) {
  const sizes = new Map(ICNS_TYPES)
  const found = []
  const off = []
  for (const [type, bytes] of icnsEntries(icns)) {
    if (!sizes.has(type)) continue
    found.push(type)
    let diff
    try {
      diff = maxChannelDiff(decodePng(iconFile(appIconName(sizes.get(type)))), decodePng(bytes))
    } catch (error) {
      off.push(`${type} unreadable: ${error.message}`)
      continue
    }
    if (diff > MAX_CHANNEL_DIFF) off.push(`${type} off by ${diff}`)
  }
  checks.ok(
    `icon.icns holds the kit's app icon at all ${sizes.size} sizes`,
    off.length === 0 && found.length === sizes.size,
    `${[...sizes.keys()].join(' ')}, each within ${MAX_CHANNEL_DIFF}`,
    [...off, `entries: ${found.join(' ')}`].join('; ')
  )
}

/** The largest PNG frame of an .ico, which the Windows build embeds in the executable unchanged. */
export function largestIcoFrame(ico) {
  let best = null
  for (let i = 0; i < ico.readUInt16LE(4); i++) {
    const entry = 6 + i * 16
    const frame = ico.subarray(ico.readUInt32LE(entry + 12), ico.readUInt32LE(entry + 12) + ico.readUInt32LE(entry + 8))
    const size = decodePng(frame).width
    if (!best || size > best.size) best = { size, frame }
  }
  return best.frame
}
