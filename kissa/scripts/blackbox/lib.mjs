import { spawn, spawnSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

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
  const version = process.env.KISSA_VERSION
  if (!version) {
    throw new Error('Set KISSA_VERSION to the version this build was given')
  }
  return version
}

// Windows is left alone: Electron reads %APPDATA% from the shell's known folders, not the
// environment, so the Windows check runs on the runner's own (fresh) profile instead.
export function makeTempHome() {
  const root = mkdtempSync(join(tmpdir(), 'kissa-home-'))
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
