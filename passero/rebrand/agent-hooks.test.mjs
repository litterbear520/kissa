import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { after, before, test } from 'node:test'
import { importFromTree, treeFunction, treeText } from './tree-loader.mjs'

const COMMANDS = 'src/main/agent-hooks/installation/commands'
const app = {}
for (const tree of ['orca', 'passero']) {
  app[tree] = {
    ...(await importFromTree(tree, `${COMMANDS}/managed-hook-command-ownership.ts`)),
    ...(await importFromTree(tree, `${COMMANDS}/runtime-home-hook-command.ts`)),
    ...(await importFromTree(tree, 'src/main/codex/hooks/definitions/codex-hook-command-form.ts')),
    ...(await importFromTree(tree, 'src/main/uninstall/orca-install-identity.ts'))
  }
}

const CLAUDE = new Set(['claude-hook.sh', 'claude-hook.cmd'])
const CODEX = new Set(['codex-hook.sh', 'codex-hook.cmd'])
const owns = (tree, command, names = CLAUDE, agent = 'claude') => app[tree].isOwnedManagedHookCommand(command, names, agent)

const writtenHookEntries = (tree) => ({
  claude: app[tree].wrapRuntimeHomeHookCommand('claude-hook', { neutralJsonWhenMissing: true }),
  claudeCompact: app[tree].wrapRuntimeHomePosixHookCommand('claude-hook'),
  codex: app[tree].buildCodexHookCommand('', 'linux')
})
const orca = writtenHookEntries('orca')
const passero = writtenHookEntries('passero')
const ORCA_LITERALS = [
  '"${HOME-}/.orca/agent-hooks/claude-hook.sh"',
  '/bin/sh "/Users/u/.orca/agent-hooks/claude-hook.sh"',
  '"C:\\Users\\u\\.orca\\agent-hooks\\orca-agent-hook.exe" claude',
  "$scriptPath = Join-Path $env:USERPROFILE '.orca\\agent-hooks\\claude-hook.cmd'; if (Test-Path -LiteralPath $scriptPath -PathType Leaf) { & $scriptPath; exit $LASTEXITCODE }; [Console]::In.ReadToEnd() | Out-Null; Write-Output '{}'; exit 0"
]
const PASSERO_LITERALS = ORCA_LITERALS.map((command) => command.replace(/\.orca([\\/]+)agent-hooks/, '.passero$1hooks'))

test("Passero owns its own hook entries and never official Orca's", () => {
  for (const name of ['claude', 'claudeCompact']) {
    assert.equal(owns('passero', passero[name]), true, `Passero's ${name} entry`)
    assert.equal(owns('passero', orca[name]), false, `Orca's ${name} entry`)
  }
  assert.equal(owns('passero', passero.codex, CODEX, 'codex'), true)
  assert.equal(owns('passero', orca.codex, CODEX, 'codex'), false)
  for (const command of PASSERO_LITERALS) assert.equal(owns('passero', command), true, command)
  for (const command of ORCA_LITERALS) assert.equal(owns('passero', command), false, command)
})

test("official Orca's own matcher leaves Passero's hook entries alone", () => {
  for (const name of ['claude', 'claudeCompact']) {
    assert.equal(owns('orca', orca[name]), true, `Orca's ${name} entry`)
    assert.equal(owns('orca', passero[name]), false, `Passero's ${name} entry`)
  }
  assert.equal(owns('orca', orca.codex, CODEX, 'codex'), true)
  assert.equal(owns('orca', passero.codex, CODEX, 'codex'), false)
  for (const command of ORCA_LITERALS) assert.equal(owns('orca', command), true, command)
  for (const command of PASSERO_LITERALS) assert.equal(owns('orca', command), false, command)
})

const scratch = mkdtempSync(join(tmpdir(), 'passero-agent-hooks-'))
after(() => rmSync(scratch, { recursive: true, force: true }))

const runsScript = (command, home, env) => {
  const marker = join(home, 'ran')
  rmSync(marker, { force: true })
  const result = spawnSync('/bin/sh', ['-c', command], {
    input: '{}',
    encoding: 'utf8',
    env: { PATH: process.env.PATH, HOME: home, ...env }
  })
  assert.equal(result.status, 0, result.stderr)
  return existsSync(marker)
}

before(() => {
  for (const folder of ['.orca/agent-hooks', '.passero/hooks']) {
    const script = join(scratch, folder, 'codex-hook.sh')
    mkdirSync(dirname(script), { recursive: true })
    writeFileSync(script, ': > "$HOME/ran"\n')
    chmodSync(script, 0o755)
  }
})

test('each app runs its Codex hook script only in its own terminals', { skip: process.platform === 'win32' }, () => {
  const orcaTerminal = { ORCA_PANE_KEY: 'pane', ORCA_AGENT_HOOK_PORT: '4000' }
  const passeroTerminal = { ORCA_PANE_KEY: 'pane', PASSERO_AGENT_HOOK_PORT: '4001' }
  assert.equal(runsScript(orca.codex, scratch, orcaTerminal), true)
  assert.equal(runsScript(passero.codex, scratch, passeroTerminal), true)
  assert.equal(runsScript(orca.codex, scratch, passeroTerminal), false)
  assert.equal(runsScript(passero.codex, scratch, orcaTerminal), false)
  assert.equal(runsScript(passero.codex, scratch, { ...passeroTerminal, ORCA_AGENT_HOOK_ROOT: join(scratch, 'orca-root') }), true)
})

const ORCA_INSTALLS = [
  '/opt/homebrew/Caskroom/orca',
  'C:\\Users\\u\\AppData\\Local\\Programs\\Orca\\Orca.exe',
  '/opt/Orca/orca-ide'
]
const PASSERO_INSTALLS = ['C:\\Program Files\\Passero\\Passero.exe', '/opt/Passero/passero']
const machine = (installed) => ({
  homeDir: '/Users/u',
  env: { LOCALAPPDATA: 'C:\\Users\\u\\AppData\\Local', ProgramFiles: 'C:\\Program Files', APPIMAGE: '/home/u/Passero.AppImage' },
  isPackaged: true,
  linuxPackageType: null,
  exists: async (path) => installed.includes(path),
  listDir: async (dir) => (dir === '/Applications' ? installed.filter((name) => name.endsWith('.app')) : []),
  readText: async (path) =>
    path.endsWith('Orca.app/Contents/Info.plist')
      ? '<string>com.stablyai.orca</string>'
      : path.endsWith('Passero 2.app/Contents/Info.plist')
        ? '<string>com.litterbear520.passero</string>'
        : null
})
const PLATFORMS = {
  darwin: '/Applications/Passero.app/Contents/MacOS/Passero',
  win32: 'C:\\Users\\u\\AppData\\Local\\Programs\\Passero\\Passero.exe',
  linux: '/home/u/Passero.AppImage'
}
const identity = (tree, platform, installed) =>
  app[tree].resolveOrcaInstallIdentity({ ...machine(installed), platform, exePath: PLATFORMS[platform] })

test("uninstall treats only another Passero as sharing its hooks and never offers Orca's Homebrew cask", async () => {
  for (const platform of Object.keys(PLATFORMS)) {
    const withOrca = await identity('passero', platform, [...ORCA_INSTALLS, 'Orca.app'])
    assert.equal(withOrca.otherOrcaBuildName, null, `${platform}: official Orca is not another Passero`)
    assert.equal(withOrca.removeAppCommand, null, `${platform}: no command that removes Orca`)
    const withOrcaUnbranded = await identity('orca', platform, [...ORCA_INSTALLS, 'Orca.app'])
    assert.notEqual(withOrcaUnbranded.otherOrcaBuildName, null, `${platform}: upstream sees Orca`)
  }
  const seen = await Promise.all(
    Object.keys(PLATFORMS).map(async (platform) => (await identity('passero', platform, [...PASSERO_INSTALLS, 'Passero 2.app'])).otherOrcaBuildName)
  )
  assert.deepEqual(seen, ['Passero 2', 'Passero in C:\\Program Files\\Passero', 'Passero (system package)'])
})

// These modules import npm packages or TypeScript the loader cannot strip, so the names are read where they are declared.
const DECLARED_NAMES = {
  'src/main/opencode/status-hooks/hook-service.ts': /pluginFileName: '([^']+)'/g,
  'src/main/opencode/status-hooks/plugin-source/status-plugin-factory-source.ts': /const pluginID = .*'([^']+)' : '([^']+)'/g,
  'src/main/agent-hooks/installation/opencode-pi-plugin-hook-files.ts': /OPENCODE_PLUGIN_FILES = \[.*'([^']+)'\]/g,
  'src/main/pi/managed-extensions/agent-status/agent-status-extension-source.ts': /STATUS_EXTENSION_FILE = '([^']+)'/g,
  'src/wsl-guest/plugins/overlays/plugin-overlay.ts': /\b(?:OPENCODE2?_PLUGIN|PI_EXTENSION)_FILE = '([^']+)'/g,
  'src/wsl-guest/plugins/opencode/opencode-canonical-config.ts': /'opencode2' \? '([^']+)' : '([^']+)'/g,
  'src/main/dsh/dsh-home-patch.ts': /(?:MARKER|ROW_ID) = '([^']+)'/g,
  'src/main/kimi/kimi-hook-config-toml.ts': /(?:start|end)Marker: '([^']+)'/g,
  'src/main/hermes/hermes-managed-plugin-source.ts': /PLUGIN_MARKER = '([^']+)'/g,
  'src/main/amp/agent-status-plugin-source.ts': /PLUGIN_MARKER = '([^']+)'/g,
  'src/main/pi/managed-extensions/titlebar-extension-service.ts': /MANAGED_EXTENSION_MARKER = '([^']+)'/g,
  'src/main/codex/hooks/reconciliation/codex-hook-legacy-cleanup.ts': /LEGACY_ORCA_PROFILE_\w+ = '([^']+)'/g,
  'src/main/claude/agent-view/agent-view-binding-plan.ts': /(?:owner: |markerName = )'([^']+)'/g,
  'src/shared/agent-hook-listener/providers/claude/view/claude-agent-view-constants.ts': /CLAUDE_AGENT_VIEW_(?:COMMAND|PLUGIN) = '([^']+)'/g,
  'src/main/claude/theme-sync/claude-code-theme-sync.ts': /THEME_SETTING = '([^']+)'|'themes', '([^']+)'/g,
  'src/shared/agent-launch/plugins/opencode/opencode-startup-prompt-install.ts': /PLUGIN_DIRECTORY = '([^']+)'/g,
  'src/main/mcp-servers/terminal/terminal-mcp-pi-adapter.ts': /EXTENSION_FILE = '([^']+)'/g,
  'src/shared/agent-session/lifecycle/launch/agent-session-caller-env.ts': /dir: '([^']+)'/g,
  'src/main/cursor/cursor-opening-rule.ts': /OPENING_RULE_FILE = '([^']+)'/g,
  'src/main/antigravity/native-file-credential-stage.ts': /STAGE_DIR_NAME = '([^']+)'/g,
  'src/main/claude-accounts/sign-in/claude-sign-in-browser.ts': /HELPER_NAME = '([^']+)'/g,
  'src/main/mcp-servers/agent-configs/agent-config-held-recovery.ts': /HELD_MARKER = '([^']+)'/g,
  'src/shared/agent-hook-listener/transport/wsl-hook-relay-contract.ts': /RELAY_DIR = '([^']+)'/g,
  'src/wsl-guest/agent-hooks/server/agent-hook-endpoint-coordinates.ts': /RELAY_HOOKS_DIR_NAME = '([^']+)'/g
}
const declaredNames = (tree) =>
  Object.entries(DECLARED_NAMES).flatMap(([file, pattern]) => {
    const names = [...treeText(tree, file).matchAll(pattern)].flatMap((match) => match.slice(1).filter(Boolean))
    assert.notEqual(names.length, 0, `${file} no longer declares its names this way`)
    return names
  })

test("Passero's agent hook files, plugins, markers, staging names and WSL relay folders never take official Orca's names", async () => {
  const names = async (tree) => {
    const amp = await importFromTree(tree, 'src/main/amp/managed-plugin-install-status.ts')
    const kiro = await importFromTree(tree, 'src/main/kiro/standalone-hook-settings.ts')
    const hermes = await importFromTree(tree, 'src/main/hermes/hermes-managed-plugin-source.ts')
    const antigravity = await importFromTree(tree, 'src/main/antigravity/hook-events.ts')
    const openCode = await importFromTree(tree, 'src/main/opencode/status-hooks/overlay-dir-names.ts')
    const piTitlebar = await importFromTree(tree, 'src/main/pi/managed-extensions/titlebar-extension-source.ts')
    const piPrefill = await importFromTree(tree, 'src/main/pi/managed-extensions/prefill-extension-source.ts')
    const wslOmp = await importFromTree(tree, 'src/wsl-guest/plugins/overlays/omp-status-extension.ts')
    return [
      amp.getPluginPath(),
      kiro.getKiroStandaloneHooksFilePath(),
      ...kiro.buildKiroStandaloneHooksFile('true').hooks.map((hook) => hook.name),
      hermes.HERMES_PLUGIN_NAME,
      antigravity.ANTIGRAVITY_HOOK_BUNDLE_NAME,
      openCode.ORCA_OPENCODE_PLUGIN_FILE,
      piTitlebar.ORCA_PI_EXTENSION_FILE,
      piPrefill.ORCA_PI_PREFILL_EXTENSION_FILE,
      relative(join(scratch, `wsl-${tree}`), wslOmp.writeRelayOmpStatusExtension(join(scratch, `wsl-${tree}`), '// marker\n')),
      ...declaredNames(tree)
    ]
  }
  const orcaNames = await names('orca')
  const shared = (await names('passero')).filter((name) => orcaNames.includes(name))
  assert.deepEqual(shared, [])
})

test("a crashed agent config write is put back only by the app that held it, Passero's by Passero and official Orca's by Orca", async () => {
  const recovery = 'src/main/mcp-servers/agent-configs/agent-config-held-recovery.ts'
  const apps = {
    orca: await importFromTree('orca', recovery),
    passero: await importFromTree('passero', recovery)
  }
  for (const [writer, reader] of [['passero', 'passero'], ['orca', 'orca'], ['orca', 'passero'], ['passero', 'orca']]) {
    const target = join(scratch, `held-${writer}-${reader}`, 'settings.json')
    mkdirSync(dirname(target))
    const held = apps[writer].newHeldPathOf(target)
    writeFileSync(held, `{"by":"${writer}"}`)

    const { recovered } = await apps[reader].recoverStaleHeldConfigs(target)

    assert.equal(recovered, writer === reader, `${reader} recovers ${writer}'s held file`)
    assert.equal(existsSync(target), writer === reader)
    assert.equal(existsSync(held), writer !== reader)
  }
})

const savedCodexHashes = async (tree, versions) => {
  const { createManagedCommandMatcher } = await importFromTree(tree, `${COMMANDS}/managed-hook-command-matching.ts`)
  const { getCodexManagedScriptFileName } = await importFromTree(tree, 'src/main/codex/hooks/definitions/codex-hook-identity.ts')
  const readEveryMemoizedCodexHookHashes = treeFunction(tree, 'src/main/codex/trust/hooks/codex-hook-trust-memo.ts', 'readEveryMemoizedCodexHookHashes', {
    readMemoSync: () => ({ binaries: {}, versions }),
    createManagedCommandMatcher,
    getCodexManagedScriptFileName
  })
  return readEveryMemoizedCodexHookHashes()
}

test("Passero counts only its own saved Codex answers as its approvals, so it never drops official Orca's Codex approvals as stale", async () => {
  const windows = (tree, script) => app[tree].buildCodexHookCommand(script, 'win32', {})
  const orcaAnswerSavedByOldPassero = { command: orca.codex, hashes: { session_start: 'orca-hash' } }
  const versions = {
    'codex-cli 0.171.0': orcaAnswerSavedByOldPassero,
    'codex-cli 0.172.0': { command: windows('orca', 'C:/Users/u/.orca/agent-hooks/codex-hook.cmd'), hashes: { session_start: 'orca-windows-hash' } },
    'codex-cli 0.177.3': { command: passero.codex, hashes: { session_start: 'passero-hash' } },
    'codex-cli 0.177.4': { command: windows('passero', 'C:/Users/u/.passero/hooks/codex-hook.cmd'), hashes: { session_start: 'passero-windows-hash' } },
    'codex-cli 0.177.5': { command: windows('passero', 'C:/Users/Jane Doe/.passero/hooks/codex-hook.cmd'), hashes: { session_start: 'passero-windows-quoted-hash' } }
  }
  assert.deepEqual(
    (await savedCodexHashes('passero', versions)).map((hashes) => hashes.session_start),
    ['passero-hash', 'passero-windows-hash', 'passero-windows-quoted-hash']
  )
  assert.ok((await savedCodexHashes('orca', versions)).some((hashes) => hashes.session_start === 'orca-hash'), 'official Orca still counts its own saved answers')
})
