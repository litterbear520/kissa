import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'
import { checkHomeNames, scanHomeNames } from './home-names.mjs'
import { HOME_NAME_ALLOW } from './rules.mjs'

const scratch = mkdtempSync(join(tmpdir(), 'passero-home-names-'))
after(() => rmSync(scratch, { recursive: true, force: true }))

function tree(name, files) {
  const root = join(scratch, name)
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), text)
  }
  return root
}

const found = (root) => scanHomeNames(root).map(({ file, token, kind }) => `${file} ${token} ${kind}`)

test('the scanner sees Orca names in path segment arrays, regex and glob patterns, and renderer text', () => {
  const root = tree('kinds', {
    'src/main/a.ts': [
      "export const ROOT_SEGMENTS = ['.local', 'share', 'orca', 'accounts']",
      "const backups = [home, '.agents', '.orca-backups'].join(separator)",
      'const STAGED = /^\\.orca-import-[^-]+\\.tmp$/',
      "const legacy = new RegExp('^\\\\.orca-held\\\\.')",
      "const sweep = 'find \"$HOME\" -name \".orca-relay*\" -delete'"
    ].join('\n'),
    'src/renderer/src/b.tsx': "const hint = t('key', 'Saved in ~/.orca/keybindings.json')\n"
  })
  assert.deepEqual(found(root).sort(), [
    'src/main/a.ts .orca-backups path-segment',
    'src/main/a.ts .orca-held regex',
    'src/main/a.ts .orca-import- regex',
    'src/main/a.ts .orca-relay glob',
    'src/main/a.ts orca path-segment',
    'src/renderer/src/b.tsx .orca path'
  ])
})

test('ids, schemes and joined keys that only look like names are not hits', () => {
  const root = tree('not-names', {
    'src/main/c.ts': [
      "const key = ['orca', encodePart(id)].join(KEY_DELIMITER)",
      'const PASTED = /\\(orca-paste:[0-9a-f-]{36}\\)/',
      'const route = /^persist:orca-browser-v1-[a-f0-9]{64}$/',
      'const ratio = total / orcaCount / 2'
    ].join('\n')
  })
  assert.deepEqual(found(root), [])
})

test('an allow group excuses a name only in the files it lists', () => {
  const lock = "const shared = join(home, 'Library', 'Caches', 'orca-imessage')\n"
  const root = tree('scope', { 'src/main/imessage/imessage-worker.ts': lock, 'src/main/other/new-writer.ts': lock })
  const { unexplained, counts } = checkHomeNames(root, HOME_NAME_ALLOW)
  assert.equal(counts.get('imessage-login-lock'), 1)
  assert.deepEqual(
    unexplained.map(({ file, token }) => `${file} ${token}`),
    ['src/main/other/new-writer.ts orca-imessage']
  )
})

test('every allow group lists the files it covers', () => {
  assert.deepEqual(
    HOME_NAME_ALLOW.filter((group) => !group.files?.length).map((group) => group.id),
    []
  )
})
