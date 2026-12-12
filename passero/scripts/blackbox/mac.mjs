#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { homedir, userInfo } from 'node:os'
import { join, resolve } from 'node:path'
import { IDENTITY, UPSTREAM } from '../../identity.mjs'
import { appIconName } from '../../rebrand/rules.mjs'
import {
  Checks,
  checkCarriesIcon,
  checkIcnsIsKit,
  checkNoOrcaIcons,
  checkOrcaHomeUntouched,
  expectedVersion,
  launchUntil,
  makeTempHome,
  readKeyValues,
  run
} from './lib.mjs'

const checks = new Checks()
const version = expectedVersion()
const dist = resolve(process.argv[2] ?? 'dist')
const apps = readdirSync(dist)
  .filter((name) => name.startsWith('mac'))
  .flatMap((name) => readdirSync(join(dist, name)).filter((app) => app.endsWith('.app')).map((app) => join(dist, name, app)))
if (apps.length !== 1) {
  throw new Error(`expected one .app under ${dist}/mac*, found: ${apps.join(', ') || 'none'}`)
}
const app = apps[0]
const contents = join(app, 'Contents')
console.log(`Checking ${app}`)

const plistJson = run('plutil', ['-convert', 'json', '-o', '-', join(contents, 'Info.plist')])
const plist = JSON.parse(plistJson.stdout)
checks.equal('CFBundleIdentifier', IDENTITY.appId, plist.CFBundleIdentifier)
checks.equal('CFBundleName', IDENTITY.productName, plist.CFBundleName)
checks.equal('CFBundleShortVersionString', version, plist.CFBundleShortVersionString)
const schemes = (plist.CFBundleURLTypes ?? []).flatMap((type) => type.CFBundleURLSchemes ?? [])
checks.ok(
  'CFBundleURLSchemes',
  schemes.includes(IDENTITY.protocol) && !schemes.includes(UPSTREAM.packageName),
  `${IDENTITY.protocol} and not ${UPSTREAM.packageName}`,
  schemes.join(', ')
)

if (process.env.PASSERO_MAC_SIGNED === '1') {
  const details = run('codesign', ['-dv', '--verbose=4', app])
  const authority = /^Authority=(.*)$/m.exec(details.stderr)?.[1]
  checks.equal('codesign authority', IDENTITY.macSigningIdentity, authority)
  const verify = run('codesign', ['--verify', '--deep', '--strict', '--verbose=2', app], { timeout: 300_000 })
  checks.ok('codesign --verify --deep --strict', verify.status === 0, 'exit 0', `exit ${verify.status}: ${verify.stderr.slice(-2000)}`)
  console.log(run('codesign', ['-d', '-r-', app]).stdout.trim())
} else {
  console.log('SKIP signature checks: this build is unsigned (PASSERO_MAC_SIGNED is not 1)')
}

const update = readKeyValues(join(contents, 'Resources', 'app-update.yml'))
checks.equal('app-update.yml owner', IDENTITY.releaseRepo.owner, update.owner)
checks.equal('app-update.yml repo', IDENTITY.releaseRepo.repo, update.repo)

checkNoOrcaIcons(checks, app)
const icns = join(contents, 'Resources', plist.CFBundleIconFile.endsWith('.icns') ? plist.CFBundleIconFile : `${plist.CFBundleIconFile}.icns`)
if (existsSync(icns)) checkIcnsIsKit(checks, readFileSync(icns))
else checks.fail('app icon', icns, 'missing')
for (const name of [appIconName(1024), 'passero-menu-barTemplate.png', 'passero-menu-barTemplate@2x.png']) checkCarriesIcon(checks, app, name)

const builtArch = 'arm64'
for (const binary of [join(contents, 'MacOS', plist.CFBundleExecutable), join(contents, 'Resources', 'bin', 'orca-terminal-host')]) {
  const archs = run('lipo', ['-archs', binary])
  checks.equal(`${binary.slice(contents.length + 1)} architecture`, builtArch, archs.stdout.trim() || archs.stderr.trim())
}

if (process.env.RUNNER_ARCH === 'ARM64' && process.arch !== builtArch) {
  checks.fail('Node runs natively on this Apple silicon runner', builtArch, process.arch)
}

if (process.arch === builtArch) {
  const cli = join(contents, 'Resources', 'bin', UPSTREAM.packageName)
  const cliVersion = run(cli, ['--version'])
  checks.equal(`Resources/bin/${UPSTREAM.packageName} --version`, version, cliVersion.stdout.trim() || cliVersion.stderr.trim())

  // macOS may resolve the home folder from the user record rather than the environment, so the launch
  // is judged in both the temporary home and the runner's own one.
  const home = makeTempHome()
  const homes = [home.root, userInfo().homedir || homedir()]
  const support = (base, name) => join(base, 'Library', 'Application Support', name)
  const launch = await launchUntil({
    command: join(contents, 'MacOS', plist.CFBundleExecutable),
    env: home.env,
    readyPaths: homes.map((base) => support(base, IDENTITY.packageName)),
    logDir: home.root
  })
  checks.ok(
    'launch creates Application Support/passero and keeps running',
    launch.ready !== null && launch.exited === null,
    `${homes.map((base) => support(base, IDENTITY.packageName)).join(' or ')}, still running`,
    `${launch.ready ?? 'nothing'}; exit ${JSON.stringify(launch.exited)}\n${launch.log}`
  )
  for (const base of homes) {
    checks.ok(
      `launch leaves Application Support/${UPSTREAM.packageName} alone (${base})`,
      !existsSync(support(base, UPSTREAM.packageName)),
      'missing',
      'exists'
    )
    checkOrcaHomeUntouched(checks, base, UPSTREAM)
  }
} else {
  // An Intel runner cannot run the arm64 app; the launch is checked by hand on an Apple-silicon Mac.
  const stamped = JSON.parse(readFileSync(join(contents, 'Resources', 'app.asar.unpacked', 'out', 'package.json'), 'utf8'))
  checks.equal('packaged CLI version', version, stamped.version)
  console.log(`SKIP CLI run and app launch: this ${process.arch} host cannot run the ${builtArch} app`)
}

checks.finish('macOS app')
