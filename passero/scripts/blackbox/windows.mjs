#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { IDENTITY, UPSTREAM } from '../../identity.mjs'
import { appIconName } from '../../rebrand/rules.mjs'
import { parseManifest } from '../update-manifest.mjs'
import {
  Checks,
  checkCarriesIcon,
  checkNoOrcaIcons,
  diffSnapshots,
  killProcessesUnder,
  largestIcoFrame,
  launchUntil,
  entries,
  iconFile,
  powershell,
  psString,
  readKeyValues,
  run,
  snapshotTree
} from './lib.mjs'

const checks = new Checks()
const dist = resolve(process.argv[2] ?? 'dist')
const work = mkdtempSync(join(tmpdir(), 'passero-windows-'))
const appData = process.env.APPDATA
const passeroSetup = join(dist, parseManifest(readFileSync(join(dist, 'latest.yml'), 'utf8')).path)

const claudeSettings = join(process.env.USERPROFILE, '.claude', 'settings.json')
// The form official Orca writes for Claude on Windows; the runner has no Claude, so Orca writes none itself.
const ORCA_CLAUDE_HOOK =
  "$scriptPath = Join-Path $env:USERPROFILE '.orca\\agent-hooks\\claude-hook.cmd'; if (Test-Path -LiteralPath $scriptPath -PathType Leaf) { & $scriptPath; exit $LASTEXITCODE }; [Console]::In.ReadToEnd() | Out-Null; Write-Output '{}'; exit 0"
// Foreground launches: a background launch never registers its URL scheme.
const FOREGROUND = { ORCA_BACKGROUND_LAUNCH: '' }

const orcaSetup = await downloadOfficialInstaller()
const orca = install(orcaSetup, UPSTREAM.productName)
const orcaData = join(appData, UPSTREAM.packageName)
const orcaLaunch = await launchUntil({ command: orca.exe, env: FOREGROUND, readyPaths: [orcaData], logDir: work })
killProcessesUnder(orca.dir)
if (!orcaLaunch.ready) {
  throw new Error(`official Orca never created ${orcaData}; exit ${JSON.stringify(orcaLaunch.exited)}\n${orcaLaunch.log}`)
}
mkdirSync(dirname(claudeSettings), { recursive: true })
writeFileSync(
  claudeSettings,
  `${JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: 'command', command: ORCA_CLAUDE_HOOK, shell: 'powershell', timeout: 10 }] }] } }, null, 2)}\n`
)
const orcaHookEntries = sharedHookEntries()
// Seeded so the folder is never empty; Passero must leave every file here byte for byte.
const orcaHooks = join(process.env.USERPROFILE, UPSTREAM.homeDirName, 'agent-hooks')
mkdirSync(orcaHooks, { recursive: true })
if (!existsSync(join(orcaHooks, 'claude-hook.cmd'))) writeFileSync(join(orcaHooks, 'claude-hook.cmd'), '@echo off\r\nexit /b 0\r\n')
const before = {
  hooks: snapshotTree(orcaHooks, { byContent: true }),
  data: snapshotTree(orcaData),
  install: snapshotTree(orca.dir),
  registry: orcaRegistry()
}

const passero = install(passeroSetup, IDENTITY.productName)
const passeroData = join(appData, IDENTITY.packageName)
const passeroLaunch = await launchUntil({ command: passero.exe, env: FOREGROUND, readyPaths: [passeroData], logDir: work })
killProcessesUnder(passero.dir)
checks.ok(`launch creates %APPDATA%\\${IDENTITY.packageName}`, passeroLaunch.ready === passeroData, passeroData, `nothing; exit ${JSON.stringify(passeroLaunch.exited)}\n${passeroLaunch.log}`)
for (const name of [`${IDENTITY.cliCommand}.exe`, `${IDENTITY.cliCommand}.cmd`]) {
  checks.ok(`resources\\bin\\${name}`, existsSync(join(passero.dir, 'resources', 'bin', name)), join(passero.dir, 'resources', 'bin', name), 'missing')
}
const update = readKeyValues(join(passero.dir, 'resources', 'app-update.yml'))
checks.equal('app-update.yml owner', IDENTITY.releaseRepo.owner, update.owner)
checks.equal('app-update.yml repo', IDENTITY.releaseRepo.repo, update.repo)
const handler = regDefault(`HKCU\\Software\\Classes\\${IDENTITY.protocol}\\shell\\open\\command`)
checks.ok(
  `${IDENTITY.protocol}:// handler starts Passero`,
  handler !== null && handler.toLowerCase().includes(passero.exe.toLowerCase()),
  `a command that runs ${passero.exe}`,
  handler ?? 'no handler'
)
checkNoOrcaIcons(checks, passero.dir)
checkCarriesIcon(checks, passero.dir, appIconName(256))
checks.ok(`${IDENTITY.productName}.exe carries the kit's icon`, readFileSync(passero.exe).includes(largestIcoFrame(iconFile('passero.ico'))), 'the 256 px frame of passero.ico', 'not found')
compare('Orca data folder unchanged after Passero ran', diffSnapshots(before.data, snapshotTree(orcaData)))
compare('Orca registry classes unchanged after Passero ran', diffLines(before.registry, orcaRegistry()))
compare('Orca agent hook scripts unchanged after Passero ran', diffSnapshots(before.hooks, snapshotTree(orcaHooks, { byContent: true })))

const orcaAgain = runDetached(orca.exe)
// Orca gives the daemon host 60 s to start.
const daemonDeadline = Date.now() + 60_000
await sleep(20_000)
// Only the main process and the daemon host (the user's terminals) live as long as Orca; its other processes come and go on their own.
const daemonHosts = join(process.env.LOCALAPPDATA, UPSTREAM.productName, 'daemon-host-profiles')
const daemonHost = () => processesUnder(daemonHosts).filter(({ path }) => /\\(Orca\.exe|resources\\bin\\orca-terminal-host\.exe)$/i.test(path))
const isDaemonOrca = ({ path }) => /\\Orca\.exe$/i.test(path)
let daemon = daemonHost()
while (!daemon.some(isDaemonOrca) && Date.now() < daemonDeadline) {
  await sleep(1000)
  daemon = daemonHost()
}
const watched = [...processesUnder(orca.dir).filter(({ pid }) => pid === orcaAgain.pid), ...daemon]
const processKey = ({ pid, path }) => `${pid} ${path}`
const describe = (list) => list.map(processKey).join(', ') || 'none'
console.log(`Watching Orca's long-lived processes: ${describe(watched)}`)
checks.ok('official Orca runs again', watched.some(({ pid }) => pid === orcaAgain.pid), `main process ${orcaAgain.pid}`, 'not running')
checks.ok('official Orca starts its daemon host', daemon.some(isDaemonOrca), `an Orca.exe under ${daemonHosts} within 60 s`, 'no daemon host to watch')
// Official Orca has run again and may refresh its own scripts; only the uninstall is measured here.
const hooksBeforeUninstall = snapshotTree(orcaHooks, { byContent: true })
await uninstall(passero)
const survivors = new Set([...processesUnder(orca.dir), ...processesUnder(daemonHosts)].map(processKey))
const stopped = watched.filter((member) => !survivors.has(processKey(member)))
checks.ok('uninstalling Passero leaves Orca processes running', stopped.length === 0, 'the main process and daemon host still running', `stopped: ${describe(stopped)}`)
compare('Orca install folder unchanged after Passero came and went', diffSnapshots(before.install, snapshotTree(orca.dir)))
compare('Orca registry classes unchanged after Passero was uninstalled', diffLines(before.registry, orcaRegistry()))
checks.ok('Passero is gone after uninstall', !existsSync(passero.exe), `${passero.exe} removed`, 'still there')
compare('Orca agent hook entries kept after Passero was uninstalled', diffLines(orcaHookEntries.join('\n'), sharedHookEntries().join('\n')))
compare('Orca agent hook scripts unchanged after Passero was uninstalled', diffSnapshots(hooksBeforeUninstall, snapshotTree(orcaHooks, { byContent: true })))
orcaAgain.kill()
killProcessesUnder(orca.dir)

checks.finish('Windows side by side')

function compare(what, changes) {
  checks.ok(what, changes.length === 0, 'no changes', `\n    ${changes.slice(0, 50).join('\n    ')}`)
}

function sharedHookEntries() {
  if (!existsSync(claudeSettings)) {
    return []
  }
  return readFileSync(claudeSettings, 'utf8')
    .split('\n')
    .filter((line) => line.includes('agent-hooks'))
    .map((line) => line.trim())
}

function diffLines(before, after) {
  return before === after ? [] : [`before:\n${before}`, `after:\n${after}`]
}

async function downloadOfficialInstaller() {
  const base = `https://github.com/${UPSTREAM.repo}/releases/latest/download`
  const manifest = parseManifest(await (await fetch(`${base}/latest.yml`)).text())
  const response = await fetch(`${base}/${manifest.path}`)
  if (!response.ok) {
    throw new Error(`downloading ${base}/${manifest.path}: HTTP ${response.status}`)
  }
  const path = join(work, manifest.path)
  writeFileSync(path, Buffer.from(await response.arrayBuffer()))
  console.log(`Downloaded official Orca ${manifest.version}`)
  return path
}

function install(setup, productName) {
  const result = run(setup, ['/S'], { timeout: 600_000 })
  if (result.status !== 0) {
    throw new Error(`${setup} /S exited ${result.status}:\n${result.stderr}`)
  }
  const entry = uninstallEntry(productName)
  if (!entry) {
    throw new Error(`${setup} /S finished, but no uninstall entry named ${productName} exists`)
  }
  const icon = exePath(entry.DisplayIcon)
  const dir = entry.InstallLocation?.replace(/\\$/, '') || dirname(icon ?? exePath(entry.UninstallString) ?? '')
  if (!dir || dir === '.') {
    throw new Error(`the uninstall entry of ${productName} names no install folder: ${JSON.stringify(entry)}`)
  }
  const exe = icon ?? join(dir, `${productName}.exe`)
  console.log(`Installed ${productName} in ${dir}`)
  return { dir, exe, entry }
}

async function uninstall({ dir, exe, entry }) {
  const command = entry.QuietUninstallString || `${entry.UninstallString} /S`
  // Run the uninstaller itself: cmd /s /c would strip the quotes around a path with a space in it.
  const [, uninstaller, rest] = /^"([^"]+)"\s*(.*)$/.exec(command) ?? [null, command, '']
  const result = run(uninstaller, rest.split(/\s+/).filter(Boolean), { timeout: 600_000 })
  console.log(`Ran ${command}: exit ${result.status}${result.stderr ? `\n${result.stderr}` : ''}`)
  // The NSIS uninstaller copies itself away and returns at once; wait for its entry and the app to go.
  for (let i = 0; i < 180 && (uninstallEntry(entry.DisplayName) || existsSync(exe)); i += 1) {
    await sleep(1000)
  }
  if (existsSync(exe)) {
    console.log(`Still there after uninstall: entry ${JSON.stringify(uninstallEntry(entry.DisplayName))}`)
    console.log(`  files: ${(entries(dir) ?? []).join(', ')}`)
    console.log(`  processes under ${dir}: ${processesUnder(dir).map(({ pid }) => pid).join(', ') || 'none'}`)
    console.log(powershell(`Get-CimInstance Win32_Process | Where-Object { $_.Name -like '*nstall*' -or $_.Name -like 'Un_*' -or $_.Name -like 'Passero*' } | ForEach-Object { "$($_.ProcessId) $($_.Name) $($_.CommandLine)" }`).stdout.trim())
  }
}

function exePath(value) {
  return /^"?([^",]+\.exe)/i.exec(value ?? '')?.[1]
}

function uninstallEntry(productName) {
  const result = powershell(
    `Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction SilentlyContinue | ` +
      `Where-Object { $_.DisplayName -eq ${psString(productName)} -or $_.DisplayName -like ${psString(`${productName} *`)} } | ` +
      `Select-Object -First 1 DisplayName, InstallLocation, DisplayIcon, UninstallString, QuietUninstallString | ConvertTo-Json`
  )
  return result.stdout.trim() ? JSON.parse(result.stdout) : null
}

function regDefault(key) {
  const result = run('reg', ['query', key, '/ve'])
  return result.status === 0 ? /REG_\w+\s+(.*)$/m.exec(result.stdout)?.[1]?.trim() ?? '' : null
}

function orcaRegistry() {
  const result = powershell(
    `$keys = Get-ChildItem 'HKCU:\\Software\\Classes' -ErrorAction SilentlyContinue | Where-Object { $_.PSChildName -eq ${psString(UPSTREAM.packageName)} -or $_.PSChildName -like ${psString(`${UPSTREAM.productName}.*`)} } | ForEach-Object { $_.PSChildName }; ` +
      `$keys += 'Applications\\' + ${psString(`${UPSTREAM.productName}.exe`)}; ` +
      `foreach ($key in ($keys | Sort-Object)) { "[$key]"; reg query "HKCU\\Software\\Classes\\$key" /s 2>$null }`
  )
  return result.stdout.trim()
}

function processesUnder(dir) {
  const result = powershell(
    `Get-CimInstance Win32_Process -ErrorAction Stop | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith(${psString(dir)}, [StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { "$($_.ProcessId) $($_.ExecutablePath)" }`
  )
  if (result.status !== 0) {
    throw new Error(`querying processes under ${dir}: exit ${result.status}\n${result.stderr}`)
  }
  return result.stdout
    .split(/\r?\n/)
    .map((line) => /^(\d+) (.+)$/.exec(line.trim()))
    .filter(Boolean)
    .map(([, pid, path]) => ({ pid: Number(pid), path }))
}

function runDetached(exe) {
  return spawn(exe, [], { env: { ...process.env, ORCA_BACKGROUND_LAUNCH: '1' }, stdio: 'ignore' })
}
