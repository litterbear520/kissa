import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { icnsEntries } from './images.mjs'
import { iconSourceProblems, runFiles, writeIconFiles } from './rebrand.mjs'
import { appIconName, ICON_DIR, ICON_FILES, ICON_SOURCES, RULES } from './rules.mjs'

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CLI = join(REPO, 'passero', 'rebrand', 'rebrand.mjs')
const scratch = mkdtempSync(join(tmpdir(), 'passero-rebrand-'))
after(() => rmSync(scratch, { recursive: true, force: true }))

const run = (args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' })

function copyIntoScratch(name, files) {
  const root = join(scratch, name)
  for (const file of files) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    copyFileSync(join(REPO, file), join(root, file))
  }
  return root
}

test('check passes on the upstream tree this branch is built from', () => {
  const result = run(['check'])
  assert.equal(result.status, 0, result.stdout)
})

test('check fails and names the rule when upstream moves its target text', () => {
  const portFile = 'src/main/runtime/rpc/server/runtime-rpc-pairing-types.ts'
  const root = copyIntoScratch('moved', [portFile, 'src/main/startup/profile-startup/dev-instance-identity.ts'])
  const moved = readFileSync(join(root, portFile), 'utf8').replace(
    'export const DEFAULT_WS_PORT = 6768',
    'export const DEFAULT_WS_PORT: number = 6768'
  )
  writeFileSync(join(root, portFile), moved)

  const result = run(['check', '--root', root, '--only', 'default-serve-port,app-name'])

  assert.equal(result.status, 1)
  assert.match(result.stdout, /^default-serve-port .* FAIL$/m)
  assert.match(result.stdout, /^app-name .* ok$/m)
})

test('multi-line rules also match a Windows checkout with CRLF line endings', () => {
  const nsis = 'config/nsis/orca-installer-hooks.nsh'
  const ids = ['nsis-no-kill-orca-daemon', 'nsis-uninstall-no-early-shell-refresh']
  const root = copyIntoScratch('crlf', [nsis])
  writeFileSync(join(root, nsis), readFileSync(join(root, nsis), 'utf8').replace(/\r?\n/g, '\r\n'))

  const check = run(['check', '--root', root, '--only', ids.join(',')])
  assert.equal(check.status, 0, check.stdout)
  const applied = run(['apply', '--root', root, '--only', ids.join(',')])
  assert.equal(applied.status, 0, applied.stdout)
  const text = readFileSync(join(root, nsis), 'utf8')
  assert.doesNotMatch(text, /orca-terminal-daemon\.exe/)
  assert.equal(text.match(/SHChangeNotify/g).length, 1)
  assert.doesNotMatch(text, /[^\r]\n/)
})

test('customUnInstall no longer refreshes the shell before the files are deleted, and customInstall still does', () => {
  const nsis = 'config/nsis/orca-installer-hooks.nsh'
  const root = copyIntoScratch('shell-refresh', [nsis])

  // With the daemon line gone too, the leftovers check that apply runs passes on this one file.
  const applied = run(['apply', '--root', root, '--only', 'nsis-uninstall-no-early-shell-refresh,nsis-no-kill-orca-daemon'])

  assert.equal(applied.status, 0, applied.stdout)
  const text = readFileSync(join(root, nsis), 'utf8')
  const macro = (name) => new RegExp(`^!macro ${name}\\r?\\n([\\s\\S]*?)^!macroend`, 'm').exec(text)?.[1] ?? ''
  assert.match(macro('customInstall'), /SHChangeNotify/)
  assert.match(macro('customUnInstall'), /ORCA_UNREGISTER_DOCUMENT_OPEN_WITH "\.tsv"/)
  assert.doesNotMatch(macro('customUnInstall'), /SHChangeNotify/)
})

test('apply on a scratch copy leaves no forbidden token behind', () => {
  const ids = ['updater-release-repos', 'updater-release-urls', 'home-dir-local-state', 'default-serve-port']
  const root = copyIntoScratch('apply', RULES.filter((rule) => ids.includes(rule.id)).flatMap((rule) => rule.files))
  assert.equal(run(['leftovers', '--root', root]).status, 1, 'the copy starts with Orca tokens')

  const applied = run(['apply', '--root', root, '--only', ids.join(',')])

  assert.equal(applied.status, 0, applied.stdout)
  assert.equal(run(['leftovers', '--root', root]).status, 0)
  const read = (file) => readFileSync(join(root, file), 'utf8')
  assert.match(read('src/shared/updater/release-channel.ts'), /MAIN_RELEASE_REPO = 'passero-ade\/passero'/)
  assert.match(read('src/main/keybindings/keybinding-file.ts'), /join\(homePath, '\.passero', 'keybindings\.json'\)/)
})

test('leftovers names an Orca marker Passero would write into an agent home, and drops it once its rule ran', () => {
  const kimi = 'src/main/kimi/kimi-hook-config-toml.ts'
  const root = copyIntoScratch('home-names', RULES.find((rule) => rule.id === 'home-name-markers').files)
  const homeNames = () => /^leftover home-names:[\s\S]*/m.exec(run(['leftovers', '--root', root]).stdout)[0]
  assert.match(homeNames(), /^leftover home-names: FAIL[\s\S]*kimi-hook-config-toml\.ts:28: orca-managed-kimi-hooks/)

  const applied = run(['apply', '--root', root, '--only', 'home-name-markers'])

  assert.match(applied.stdout, /^apply: wrote 9 files/m)
  assert.doesNotMatch(homeNames(), new RegExp(kimi))
})

test('apply writes nothing when a count is off', () => {
  const file = 'src/main/startup/profile-startup/dev-instance-identity.ts'
  const root = copyIntoScratch('refuse', [file, 'src/main/runtime/rpc/server/runtime-rpc-pairing-types.ts'])
  const before = readFileSync(join(root, file), 'utf8')
  rmSync(join(root, 'src/main/runtime/rpc/server/runtime-rpc-pairing-types.ts'))

  const result = run(['apply', '--root', root, '--only', 'app-name,default-serve-port'])

  assert.equal(result.status, 1)
  assert.equal(readFileSync(join(root, file), 'utf8'), before)
})

test('the builder config carries Passero identity over upstream fields', () => {
  const { passeroBuilderConfig } = createRequire(import.meta.url)('../builder-overrides.cjs')
  const upstream = {
    files: ['!docs{,/**/*}'],
    appId: 'com.stablyai.orca',
    productName: 'Orca',
    protocols: [{ name: 'Orca', schemes: ['orca'] }],
    win: {
      executableName: 'Orca',
      signtoolOptions: { sign: () => {}, publisherName: 'SignPath Foundation' },
      extraResources: [
        { from: 'resources/win32/bin/orca.cmd', to: 'bin/orca.cmd' },
        { from: 'native/windows-cli-launcher/.build/orca.exe', to: 'bin/orca.exe' },
        { from: 'native/windows-agent-hook/.build/orca-agent-hook.exe', to: 'bin/orca-agent-hook.exe' }
      ]
    },
    nsis: { artifactName: 'orca-windows-setup.${ext}' },
    mac: { hardenedRuntime: true, notarize: true, target: [{ target: 'dmg', arch: ['x64', 'arm64'] }] },
    dmg: { artifactName: 'orca-macos-${arch}.${ext}' },
    linux: {
      executableName: 'orca-ide',
      desktop: { entry: { StartupWMClass: 'orca', GenericName: 'IDE' } },
      extraResources: [{ from: 'resources/linux/bin/orca-ide', to: 'bin/orca-ide' }]
    },
    appImage: { artifactName: 'orca-linux.${ext}' },
    deb: { packageName: 'orca-ide', artifactName: 'orca-ide_${version}_${arch}.${ext}' },
    rpm: { packageName: 'orca-ide', artifactName: 'orca-ide-${version}.${arch}.${ext}' },
    publish: { provider: 'github', owner: 'stablyai', repo: 'orca', releaseType: 'draft' }
  }

  const config = passeroBuilderConfig(upstream)

  assert.equal(config.appId, 'com.litterbear520.passero')
  assert.equal(config.productName, 'Passero')
  assert.deepEqual(config.protocols, [{ name: 'Passero', schemes: ['passero'] }])
  assert.deepEqual(config.extraMetadata, { name: 'passero', desktopName: 'passero.desktop' })
  assert.deepEqual(
    { owner: config.publish.owner, repo: config.publish.repo, provider: config.publish.provider },
    { owner: 'passero-ade', repo: 'passero', provider: 'github' }
  )
  assert.deepEqual(
    config.win.extraResources.map((r) => r.to),
    ['bin/passero.cmd', 'bin/passero.exe', 'bin/orca-agent-hook.exe']
  )
  assert.equal('publisherName' in config.win.signtoolOptions, false)
  assert.equal(config.win.verifyUpdateCodeSignature, false)
  assert.deepEqual(config.mac.target, [{ target: 'dmg', arch: ['arm64'] }])
  assert.equal(config.mac.notarize, false)
  assert.equal(config.linux.extraResources[0].to, 'bin/passero')
  assert.ok(config.files.includes('!passero{,/**/*}'), 'build inputs under passero/ stay out of the package')
  assert.equal(config.deb.artifactName, 'passero_${version}_${arch}.${ext}')
})

const iconNames = ICON_SOURCES.map(({ kit }) => basename(kit))

test('icon files: every target is still upstream\'s own file at the merge point', () => {
  for (const result of runFiles(REPO)) assert.equal(result.ok, true, `${result.entry.target} changed upstream`)
})

test('icon sources: the committed kit files are all there at their sizes; missing or wrong ones are named', () => {
  assert.deepEqual(iconSourceProblems(REPO), [])
  const empty = join(scratch, 'no-icons')
  mkdirSync(empty, { recursive: true })
  assert.equal(iconSourceProblems(empty).length, ICON_SOURCES.length)
  assert.match(iconSourceProblems(empty)[0], /passero-16\.png is missing; run node passero\/scripts\/import-icons\.mjs/)
  const wrong = copyIntoScratch('wrong-size', iconNames.map((name) => `${ICON_DIR}/${name}`))
  copyFileSync(join(REPO, ICON_DIR, appIconName(32)), join(wrong, ICON_DIR, appIconName(16)))
  assert.deepEqual(iconSourceProblems(wrong), [`${ICON_DIR}/passero-16.png is 32x32, not 16x16`])
})

test('writing icon files puts the kit\'s own files in place of every upstream icon', () => {
  const root = copyIntoScratch('write-icons', [...ICON_FILES.map((entry) => entry.target), ...iconNames.map((name) => `${ICON_DIR}/${name}`)])

  writeIconFiles(root)

  for (const result of runFiles(root)) assert.equal(result.ok, false, `${result.entry.target} is still upstream's`)
  const read = (file) => readFileSync(join(root, file))
  const kit = (name) => readFileSync(join(REPO, ICON_DIR, name))
  assert.deepEqual(read('resources/build/icon.png'), kit(appIconName(1024)))
  assert.deepEqual(read('resources/app-icons/orca-watercolor-mac.png'), kit(appIconName(1024)))
  assert.deepEqual(read('resources/icon.png'), kit(appIconName(256)))
  assert.deepEqual(read('resources/build/icon.ico'), kit('passero.ico'))
  assert.deepEqual(read('resources/tray/orca-menu-barTemplate.png'), kit('passero-menu-barTemplate.png'))
  assert.deepEqual(read('resources/tray/orca-menu-barTemplate@2x.png'), kit('passero-menu-barTemplate@2x.png'))
  const ic10 = icnsEntries(read('resources/build/icon.icns')).find(([type]) => type === 'ic10')[1]
  assert.deepEqual(ic10, kit(appIconName(1024)))
  assert.match(read('resources/logo.svg').toString(), /viewBox="0 0 24 24"/)
})
