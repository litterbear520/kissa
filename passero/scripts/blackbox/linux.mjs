#!/usr/bin/env node
import { accessSync, chmodSync, constants, existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { IDENTITY, UPSTREAM } from '../../identity.mjs'
import { appIconName } from '../../rebrand/rules.mjs'
import {
  Checks,
  checkCarriesIcon,
  checkNoOrcaIcons,
  checkOrcaHomeUntouched,
  entries,
  expectedVersion,
  launchUntil,
  makeTempHome,
  onlyFile,
  readKeyValues,
  run
} from './lib.mjs'

const checks = new Checks()
const version = expectedVersion()
const appImage = onlyFile(resolve(process.argv[2] ?? 'dist'), /\.AppImage$/)
const work = mkdtempSync(join(tmpdir(), 'passero-appimage-'))
chmodSync(appImage, 0o755)
const extract = run(appImage, ['--appimage-extract'], { cwd: work, timeout: 300_000 })
if (extract.status !== 0) {
  throw new Error(`${appImage} --appimage-extract failed:\n${extract.stderr}`)
}
const root = join(work, 'squashfs-root')
console.log(`Checking ${appImage}`)
checkNoOrcaIcons(checks, root)
checkCarriesIcon(checks, root, appIconName(256))

const desktopFiles = readdirSync(root).filter((name) => name.endsWith('.desktop'))
checks.equal('desktop entry file', `${IDENTITY.linuxExecutable}.desktop`, desktopFiles.join(', '))
const desktop = Object.fromEntries(
  desktopFiles.length === 1
    ? readFileSync(join(root, desktopFiles[0]), 'utf8')
        .split('\n')
        .map((line) => /^([\w-]+)=(.*)$/.exec(line))
        .filter(Boolean)
        .map((match) => [match[1], match[2]])
    : []
)
checks.equal('.desktop Name', IDENTITY.productName, desktop.Name)
checks.ok('.desktop Exec does not start Orca', desktop.Exec && !/orca/i.test(desktop.Exec), 'an Exec line without "orca"', desktop.Exec)
const mimeTypes = (desktop.MimeType ?? '').split(';').filter(Boolean)
checks.ok(
  '.desktop MimeType handles the Passero scheme only',
  mimeTypes.includes(`x-scheme-handler/${IDENTITY.protocol}`) && !mimeTypes.includes(`x-scheme-handler/${UPSTREAM.packageName}`),
  `x-scheme-handler/${IDENTITY.protocol} and no x-scheme-handler/${UPSTREAM.packageName}`,
  desktop.MimeType
)
if (desktop.StartupWMClass !== undefined) {
  checks.equal('.desktop StartupWMClass', IDENTITY.packageName, desktop.StartupWMClass)
}

const update = readKeyValues(join(root, 'resources', 'app-update.yml'))
checks.equal('app-update.yml owner', IDENTITY.releaseRepo.owner, update.owner)
checks.equal('app-update.yml repo', IDENTITY.releaseRepo.repo, update.repo)

const executable = join(root, IDENTITY.linuxExecutable)
let runnable = existsSync(executable)
try {
  accessSync(executable, constants.X_OK)
} catch {
  runnable = false
}
checks.ok('app executable', runnable, `${IDENTITY.linuxExecutable}, executable`, entries(root)?.join(', '))
const cli = join(root, 'resources', 'bin', IDENTITY.cliCommand)
const cliVersion = run(cli, ['--version'])
checks.equal(`resources/bin/${IDENTITY.cliCommand} --version`, version, cliVersion.stdout.trim() || cliVersion.stderr.trim())
const cliHelp = run(cli, ['--help'])
checks.ok(`resources/bin/${IDENTITY.cliCommand} --help`, cliHelp.status === 0, 'exit 0', `exit ${cliHelp.status}: ${cliHelp.stderr.slice(-400)}`)

const home = makeTempHome()
const passeroData = join(home.env.XDG_CONFIG_HOME, IDENTITY.packageName)
const launch = await launchUntil({
  command: executable,
  // Ubuntu 24.04 blocks the unprivileged namespaces Chromium's sandbox needs; the AppImage's own
  // desktop entry starts the app the same way.
  args: ['--no-sandbox'],
  env: home.env,
  readyPaths: [passeroData],
  logDir: home.root
})
checks.ok('launch creates ~/.config/passero and keeps running', launch.ready === passeroData && launch.exited === null, `${passeroData}, still running`, `${launch.ready ?? 'nothing'}; exit ${JSON.stringify(launch.exited)}\n${launch.log}`)
checks.ok(
  `launch leaves ~/.config/${UPSTREAM.packageName} alone`,
  !existsSync(join(home.env.XDG_CONFIG_HOME, UPSTREAM.packageName)),
  'missing',
  entries(home.env.XDG_CONFIG_HOME)?.join(', ')
)
checkOrcaHomeUntouched(checks, home.root, UPSTREAM)

checks.finish('Linux AppImage')
