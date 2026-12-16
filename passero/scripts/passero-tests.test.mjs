import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { filesChangedSinceMergePoint, planTests } from './passero-tests.mjs'

test('every changed test file is either run or reported, so a release never skips one silently', () => {
  const unitFiles = new Set(['src/a/x.test.ts', 'src/b/y.test.tsx', 'config/scripts/z.test.mjs'])
  const plan = planTests(
    [
      'src/b/y.test.tsx',
      'passero/scripts/merge-point.test.mjs',
      'src/a/x.test.ts',
      'src/a/x.ts',
      'mobile/src/phone.test.ts',
      'config/scripts/z.test.mjs',
      'tests/e2e/golden-journeys/journey.spec.ts'
    ],
    (file) => unitFiles.has(file)
  )
  assert.deepEqual(plan, {
    node: ['passero/scripts/merge-point.test.mjs'],
    vitest: ['config/scripts/z.test.mjs', 'src/a/x.test.ts', 'src/b/y.test.tsx'],
    unrun: ['mobile/src/phone.test.ts']
  })
})

test('after a merge of upstream by hand, before the sync records it, only Passero\'s own changes are tested', (t) => {
  const repo = mkdtempSync(join(tmpdir(), 'passero-tests-'))
  t.after(() => rmSync(repo, { recursive: true, force: true }))
  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.com',
    GIT_CONFIG_NOSYSTEM: '1'
  }
  const git = (...args) => execFileSync('git', args, { cwd: repo, env, encoding: 'utf8' }).trim()
  const commit = (file, message) => {
    mkdirSync(dirname(join(repo, file)), { recursive: true })
    writeFileSync(join(repo, file), `${message}\n`)
    git('add', file)
    git('commit', '-q', '-m', message)
    return git('rev-parse', 'HEAD')
  }
  git('init', '-q', '-b', 'upstream')
  const recorded = commit('src/old.test.ts', 'upstream v1')
  const newer = commit('src/upstream-only.test.ts', 'upstream v2')
  git('checkout', '-q', '-b', 'main', recorded)
  commit('passero/upstream.json', `{"version":"1","mergePoint":"${recorded}"}`)
  commit('src/passero.test.ts', 'Passero')
  git('merge', '-q', '--no-ff', '-m', `Merge upstream Orca v2 (${newer.slice(0, 10)}) [skip ci]`, newer)

  assert.deepEqual(filesChangedSinceMergePoint(repo).sort(), ['passero/upstream.json', 'src/passero.test.ts'])
})
