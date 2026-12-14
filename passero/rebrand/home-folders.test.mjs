import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { importFromTree, REPO, rewritten } from './tree-loader.mjs'

// For a module whose imports cannot load here (npm packages are not installed), runs one self-contained
// exported function from the tree apply would write.
function appliedFunction(file, name) {
  const text = rewritten.get(file) ?? readFileSync(join(REPO, file), 'utf8')
  const source = new RegExp(`^export function ${name}\\([\\s\\S]*?^\\}`, 'm').exec(text)[0].replace(/^export /, '')
  return new Function(`${stripTypeScriptTypes(source)}\nreturn ${name}`)()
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
