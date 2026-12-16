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

test("only Passero's own tests run after upstream is merged by hand, and after an older branch merges the recorded main", (t) => {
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
  const commit = (file, text, message = text) => {
    mkdirSync(dirname(join(repo, file)), { recursive: true })
    writeFileSync(join(repo, file), `${text}\n`)
    git('add', file)
    git('commit', '-q', '-m', message)
    return git('rev-parse', 'HEAD')
  }
  const record = (mergePoint) =>
    commit(
      'passero/upstream.json',
      JSON.stringify({ version: '0', mergePoint }),
      'Record upstream Orca'
    )
  const mergeUpstream = (sha) =>
    git(
      'merge',
      '-q',
      '--no-ff',
      '-m',
      `Merge upstream Orca v0 (${sha.slice(0, 10)}) [skip ci]`,
      sha
    )
  const tests = () =>
    filesChangedSinceMergePoint(repo)
      .filter((file) => file.endsWith('.test.ts'))
      .sort()

  git('init', '-q', '-b', 'upstream')
  const u1 = commit('src/u1.test.ts', 'upstream 1')
  const u2 = commit('src/u2.test.ts', 'upstream 2')
  const u3 = commit('src/u3.test.ts', 'upstream 3')
  git('checkout', '-q', '-b', 'main', u1)
  record(u1)
  commit('src/passero.test.ts', 'Passero')
  mergeUpstream(u2)
  record(u2)
  git('checkout', '-q', '-b', 'feature')
  commit('src/feature.test.ts', 'feature')
  git('checkout', '-q', 'main')

  mergeUpstream(u3)
  assert.deepEqual(tests(), ['src/passero.test.ts'])

  record(u3)
  git('checkout', '-q', 'feature')
  git('merge', '-q', '--no-ff', '-m', "Merge branch 'main' into feature", 'main')
  assert.deepEqual(tests(), ['src/feature.test.ts', 'src/passero.test.ts'])
})
