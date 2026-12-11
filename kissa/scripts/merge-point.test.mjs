import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'
import assert from 'node:assert/strict'

const SCRIPT = join(import.meta.dirname, 'merge-point.mjs')
const root = mkdtempSync(join(tmpdir(), 'kissa-merge-point-'))
after(() => rmSync(root, { recursive: true, force: true }))

const env = {
  ...process.env,
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.com',
  GIT_CONFIG_NOSYSTEM: '1',
  GITHUB_OUTPUT: '',
  GITHUB_STEP_SUMMARY: ''
}

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim()
}

function commit(cwd, file, content, message) {
  mkdirSync(dirname(join(cwd, file)), { recursive: true })
  writeFileSync(join(cwd, file), content)
  git(cwd, 'add', file)
  git(cwd, 'commit', '-q', '-m', message)
  return git(cwd, 'rev-parse', 'HEAD')
}

function fixture(name, { kissaEdit = false } = {}) {
  const dir = join(root, name)
  const upstream = join(dir, 'upstream')
  const kissa = join(dir, 'kissa')
  mkdirSync(upstream, { recursive: true })
  git(upstream, 'init', '-q', '-b', 'main')
  const a = commit(upstream, 'shared.txt', 'one\n', 'A')
  const b = commit(upstream, 'shared.txt', 'two\n', 'B')
  git(upstream, 'checkout', '-q', '-b', 'release')
  const release = commit(upstream, 'package.json', '{"version":"1.0.0"}\n', 'release: v1.0.0')
  git(upstream, 'tag', 'v1.0.0')
  git(upstream, 'checkout', '-q', 'main')
  const c = commit(upstream, 'later.txt', 'after the release\n', 'C')

  git(dir, 'clone', '-q', upstream, kissa)
  git(kissa, 'reset', '-q', '--hard', a)
  commit(kissa, 'kissa/upstream.json', '{"version":"0.9.0","mergePoint":"' + a + '"}\n', 'Kissa')
  if (kissaEdit) {
    commit(kissa, 'shared.txt', 'kissa\n', 'Kissa edits shared.txt')
  }
  return { upstream, kissa, b, c, release }
}

function runSync(cwd, upstream, extraEnv = {}) {
  return spawnSync(process.execPath, [SCRIPT, '--tag', 'v1.0.0', '--upstream', upstream], {
    cwd,
    env: { ...env, ...extraEnv },
    encoding: 'utf8'
  })
}

test('merges the commit the release was cut from, not the tag, and records it', () => {
  const { upstream, kissa, b, c, release } = fixture('merge')
  const before = git(kissa, 'rev-parse', 'HEAD')

  const result = runSync(kissa, upstream)

  assert.equal(result.status, 0, result.stderr)
  const head = git(kissa, 'rev-parse', 'HEAD')
  assert.deepEqual(git(kissa, 'rev-list', '--parents', '-n', '1', head).split(' ').slice(1), [before, b])
  assert.equal(
    git(kissa, 'log', '-1', '--format=%s'),
    `Merge upstream Orca v1.0.0 (${git(kissa, 'rev-parse', '--short', b)}) [skip ci]`
  )
  assert.deepEqual(JSON.parse(readFileSync(join(kissa, 'kissa/upstream.json'), 'utf8')), {
    version: '1.0.0',
    mergePoint: b
  })
  assert.match(git(kissa, 'show', 'HEAD:kissa/upstream.json'), /"1\.0\.0"/)
  assert.equal(git(kissa, 'status', '--porcelain'), '')
  for (const notMerged of [release, c]) {
    assert.notEqual(spawnSync('git', ['merge-base', '--is-ancestor', notMerged, head], { cwd: kissa }).status, 0)
  }
})

test('does nothing when the merge point is already merged', () => {
  const { upstream, kissa } = fixture('noop')
  assert.equal(runSync(kissa, upstream).status, 0)
  const merged = git(kissa, 'rev-parse', 'HEAD')

  const outputs = join(root, 'noop-outputs')
  writeFileSync(outputs, '')
  const again = runSync(kissa, upstream, { GITHUB_OUTPUT: outputs })

  assert.equal(again.status, 0, again.stderr)
  assert.equal(git(kissa, 'rev-parse', 'HEAD'), merged)
  assert.match(readFileSync(outputs, 'utf8'), /^state=up-to-date$/m)
})

test('a conflict aborts the merge, leaves HEAD alone and names the files', () => {
  const { upstream, kissa } = fixture('conflict', { kissaEdit: true })
  const before = git(kissa, 'rev-parse', 'HEAD')
  const summary = join(root, 'conflict-summary.md')
  writeFileSync(summary, '')

  const result = runSync(kissa, upstream, { GITHUB_STEP_SUMMARY: summary })

  assert.equal(result.status, 1)
  assert.equal(git(kissa, 'rev-parse', 'HEAD'), before)
  assert.equal(git(kissa, 'status', '--porcelain'), '')
  const lines = readFileSync(summary, 'utf8').split('\n')
  assert.equal(lines[0], 'KISSA-SYNC-CONFLICT v1.0.0')
  assert.ok(lines.includes('- `shared.txt`'), lines.join('\n'))
})

test('after a hand-resolved conflict, records the version and reports a merge to build', () => {
  const { upstream, kissa, b } = fixture('by-hand', { kissaEdit: true })
  assert.equal(runSync(kissa, upstream).status, 1)
  spawnSync('git', ['merge', '--no-ff', '-m', 'Merge by hand', b], { cwd: kissa, env })
  writeFileSync(join(kissa, 'shared.txt'), 'resolved\n')
  git(kissa, 'add', 'shared.txt')
  git(kissa, 'commit', '-q', '--no-edit')
  const byHand = git(kissa, 'rev-parse', 'HEAD')

  const outputs = join(root, 'by-hand-outputs')
  writeFileSync(outputs, '')
  const result = runSync(kissa, upstream, { GITHUB_OUTPUT: outputs })

  assert.equal(result.status, 0, result.stderr)
  assert.match(readFileSync(outputs, 'utf8'), /^state=merged$/m)
  assert.equal(git(kissa, 'rev-parse', 'HEAD~1'), byHand)
  assert.match(git(kissa, 'log', '-1', '--format=%s'), /^Record upstream Orca v1\.0\.0 \(\w+\) \[skip ci\]$/)
  assert.deepEqual(JSON.parse(readFileSync(join(kissa, 'kissa/upstream.json'), 'utf8')), {
    version: '1.0.0',
    mergePoint: b
  })
  assert.equal(git(kissa, 'status', '--porcelain'), '')
})

test('refuses a release tag that is not a stable version', () => {
  const { upstream, kissa } = fixture('rc')
  git(upstream, 'tag', 'v1.1.0-rc.1')
  const result = spawnSync(process.execPath, [SCRIPT, '--tag', 'v1.1.0-rc.1', '--upstream', upstream], {
    cwd: kissa,
    env,
    encoding: 'utf8'
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /not a stable vX\.Y\.Z tag/)
})
