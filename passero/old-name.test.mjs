import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { KEPT_OLD_NAMES } from './identity.mjs'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const SELF = 'passero/old-name.test.mjs'
const OLD_NAME = /kissa/i

const git = (args) => spawnSync('git', args, { cwd: REPO, encoding: 'utf8' }).stdout.split('\n').filter(Boolean)

test('the old name is left only in the names kept on purpose', () => {
  const paths = git(['ls-files']).filter((path) => OLD_NAME.test(path))
  const lines = git(['grep', '-n', '-i', '-I', 'kissa', '--', '.', `:!${SELF}`]).filter((line) =>
    OLD_NAME.test(KEPT_OLD_NAMES.reduce((rest, name) => rest.replaceAll(name, ''), line))
  )
  assert.deepEqual([...paths, ...lines], [])
})
