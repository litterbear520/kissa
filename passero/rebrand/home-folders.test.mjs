import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { tmpdir } from 'node:os'
import { join, posix, win32 } from 'node:path'
import { after, test } from 'node:test'
import { importFromTree, REPO, rewritten } from './tree-loader.mjs'

// For a module whose imports cannot load here (npm packages are not installed), runs one exported function
// from the tree apply would write, with the values it imports passed in.
function appliedFunction(file, name, imports = {}) {
  const text = rewritten.get(file) ?? readFileSync(join(REPO, file), 'utf8')
  const source = new RegExp(`^export function ${name}\\([\\s\\S]*?^\\}`, 'm').exec(text)[0].replace(/^export /, '')
  return new Function(...Object.keys(imports), `${stripTypeScriptTypes(source)}\nreturn ${name}`)(...Object.values(imports))
}

const scratch = mkdtempSync(join(tmpdir(), 'passero-home-folders-'))
after(() => rmSync(scratch, { recursive: true, force: true }))

test("the lock around agent settings edits lives in each app's own home folder, so Passero creates no ~/.orca", async () => {
  const lock = 'src/main/agent-hooks/installation/locking/managed-hook-install-lock.ts'
  for (const [tree, folder] of [['orca', '.orca'], ['passero', '.passero']]) {
    const home = join(scratch, `lock-${tree}`)
    mkdirSync(home)
    const { withManagedHookInstallLock } = await importFromTree(tree, lock)
    const held = await withManagedHookInstallLock(home, undefined, async () => readdirSync(home))
    assert.deepEqual(held, [folder], `${tree} holds the lock in ~/${folder}`)
  }
})

test('new projects and workspaces default to ~/passero, and the project dialog still shows that default as ~/passero/projects', async () => {
  const getDefaultWorkspaceDir = appliedFunction('src/shared/orca-profiles/constants.ts', 'getDefaultWorkspaceDir')
  const dialog = await importFromTree(
    'passero',
    'src/renderer/src/components/sidebar/project-admission/create/create-project-defaults.ts'
  )
  assert.equal(getDefaultWorkspaceDir('/Users/u'), '/Users/u/passero/workspaces')
  assert.equal(getDefaultWorkspaceDir('C:\\Users\\u'), 'C:\\Users\\u\\passero\\workspaces')
  for (const home of ['/Users/u', '/home/u', 'C:\\Users\\u']) {
    const parent = dialog.getDefaultCreateProjectParent(home)
    assert.match(parent, /[\\/]passero[\\/]projects$/)
    assert.equal(dialog.formatCreateProjectParentSummary({ parent, defaultParent: parent }), '~/passero/projects', home)
  }
})

test('a person upgrading from a Passero that defaulted to ~/orca/workspaces is offered ~/passero/projects for a new project, and a folder they picked stays', async () => {
  const getDefaultWorkspaceDir = appliedFunction('src/shared/orca-profiles/constants.ts', 'getDefaultWorkspaceDir')
  const imports = {
    ...(await importFromTree('passero', 'src/shared/file-access/cross-platform-path.ts')),
    ...(await importFromTree('passero', 'src/shared/execution-host/execution-host.ts')),
    ...(await importFromTree('passero', 'src/shared/execution-host/host-setting-overrides.ts')),
    getDefaultWorkspaceDir
  }
  for (const [home, path] of [['/Users/u', posix], ['C:\\Users\\u', win32]]) {
    const parent = appliedFunction('src/main/runtime/repositories/default-create-project-parent.ts', 'getDefaultCreateProjectParent', {
      ...imports,
      homedir: () => home,
      join: path.join,
      isAbsolute: path.isAbsolute
    })
    const suggested = path.join(home, 'passero', 'projects')
    assert.equal(parent({ workspaceDir: path.join(home, 'orca', 'workspaces') }), suggested, `${home} stored the old default`)
    assert.equal(parent({ workspaceDir: getDefaultWorkspaceDir(home) }), suggested, `${home} has the new default`)
    assert.equal(parent({}), suggested, `${home} has no workspace folder`)
    const picked = path.join(home, 'code')
    assert.equal(parent({ workspaceDir: picked }), picked, `${home} picked a folder`)
  }
})

test('inside WSL, workspaces in the old default ~/orca/workspaces stay known workspace folders, like those in ~/passero/workspaces', async () => {
  const ownership = await importFromTree('passero', 'src/shared/worktree/visibility/ownership.ts')
  const repo = { path: '\\\\wsl.localhost\\Ubuntu\\home\\u\\code\\app' }
  const settings = { workspaceDir: 'C:\\Users\\u\\passero\\workspaces', nestWorkspaces: false }
  const classify = (path) =>
    ownership.classifyWorktreeOwnership({
      repo,
      worktree: { path, isMainWorktree: false },
      settings,
      knownOrcaLayouts: ownership.buildKnownOrcaWorkspaceLayouts(settings, repo)
    })
  assert.equal(classify('\\\\wsl.localhost\\Ubuntu\\home\\u\\elsewhere\\feature'), 'external')
  for (const folder of ['passero', 'orca']) {
    assert.equal(classify(`\\\\wsl.localhost\\Ubuntu\\home\\u\\${folder}\\workspaces\\feature`), 'unknown-legacy', folder)
  }
})

test('settings and bot screens name ~/.passero, the folder where Passero keeps keybindings, bot homes and runtime keys', async () => {
  const { getUserKeybindingsPath } = await importFromTree('passero', 'src/main/keybindings/keybinding-file.ts')
  const botFolderDisplay = appliedFunction('src/renderer/src/components/bots/bot-presentation.ts', 'botFolderDisplay')
  assert.equal(botFolderDisplay('ada', false), '~/.passero/bots/ada')
  assert.equal(botFolderDisplay('ada', true), '%USERPROFILE%\\.passero\\bots\\ada')
  const locales = readdirSync(join(REPO, 'src/renderer/src/i18n/locales')).filter((name) => name.endsWith('.json'))
  assert.ok(locales.length > 1)
  for (const name of locales) {
    const file = `src/renderer/src/i18n/locales/${name}`
    const settings = JSON.parse(rewritten.get(file) ?? readFileSync(join(REPO, file), 'utf8')).auto.components.settings
    assert.equal(settings.ShortcutsPane.d8c988dab4, getUserKeybindingsPath('~'), `${name} names the keybindings file`)
    assert.match(settings.OpenAiTranscriptionKeyDialog.d246b2bdb3, /~\/\.passero(?![\w-])/, `${name} names the runtime key folder`)
  }
})
