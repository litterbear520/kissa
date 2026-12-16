import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { nextVersion } from './version.mjs'

const SCRIPT = join(import.meta.dirname, 'version.mjs')
const root = mkdtempSync(join(tmpdir(), 'passero-version-'))
after(() => rmSync(root, { recursive: true, force: true }))

const env = {
  ...process.env,
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.com',
  GIT_CONFIG_NOSYSTEM: '1',
  GITHUB_OUTPUT: ''
}

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim()
}

function checkout(name, upstreamVersion, tags) {
  const dir = join(root, name)
  const origin = join(dir, 'origin.git')
  const work = join(dir, 'work')
  mkdirSync(join(work, 'passero'), { recursive: true })
  git(dir, 'init', '-q', '--bare', origin)
  git(work, 'init', '-q', '-b', 'main')
  writeFileSync(join(work, 'passero', 'upstream.json'), JSON.stringify({ version: upstreamVersion }))
  git(work, 'add', '.')
  git(work, 'commit', '-q', '-m', 'Passero')
  for (const tag of tags) {
    git(work, 'tag', tag)
  }
  git(work, 'remote', 'add', 'origin', origin)
  git(work, 'push', '-q', '--tags', 'origin', 'main')
  for (const tag of tags) {
    git(work, 'tag', '-d', tag)
  }
  return work
}

function runNext(cwd) {
  return spawnSync(process.execPath, [SCRIPT, 'next', '--remote', 'origin'], { cwd, env, encoding: 'utf8' })
}

test('the first Passero release of an Orca version is passero.1', () => {
  const result = runNext(checkout('first', '1.4.305', ['v1.4.304-passero.3']))
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stdout.trim(), '1.4.305-passero.1')
})

test('N goes one past the largest N on origin, compared as a number', () => {
  const tags = ['v1.4.305-passero.1', 'v1.4.305-passero.2', 'v1.4.305-passero.10', 'v1.4.306-passero.40', 'v1.4.305']
  const result = runNext(checkout('past-tags', '1.4.305', tags))
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stdout.trim(), '1.4.305-passero.11')
})

test('release names without a tag yet, such as drafts, also count', () => {
  assert.equal(nextVersion('1.4.305', ['v1.4.305-passero.1', 'v1.4.305-passero.4']), '1.4.305-passero.5')
})

test('never produces a version without the suffix', () => {
  assert.throws(() => nextVersion('1.4.305-rc.1', []), /not X\.Y\.Z/)
  assert.throws(() => nextVersion('', []), /not X\.Y\.Z/)
})

test("ui22 temporary failure for the sync dry run", () => assert.equal(1, 2))
