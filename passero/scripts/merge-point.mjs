#!/usr/bin/env node
// The merge point is the main-line commit the newest stable Orca release was cut from:
// `git merge-base <release tag> upstream/main`. The tag itself is never merged, because upstream's
// release commit only rewrites package.json's version on a side branch.
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { UPSTREAM } from '../identity.mjs'

export const UPSTREAM_JSON = join('passero', 'upstream.json')
const UPSTREAM_REMOTE = 'upstream'
const UPSTREAM_MAIN = `refs/remotes/${UPSTREAM_REMOTE}/main`

function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

function gitSucceeds(cwd, args) {
  return spawnSync('git', args, { cwd, stdio: 'ignore' }).status === 0
}

export function versionOfTag(tag) {
  const match = /^v(\d+\.\d+\.\d+)$/.exec(tag)
  if (!match) {
    throw new Error(`Upstream release tag ${tag} is not a stable vX.Y.Z tag`)
  }
  return match[1]
}

export function latestUpstreamReleaseTag() {
  // /releases/latest only returns a published release that is not a prerelease.
  return execFileSync('gh', ['api', `repos/${UPSTREAM.repo}/releases/latest`, '--jq', '.tag_name'], {
    encoding: 'utf8'
  }).trim()
}

export function findMergePoint(cwd, { tag, upstreamUrl }) {
  const version = versionOfTag(tag)
  if (gitSucceeds(cwd, ['remote', 'get-url', UPSTREAM_REMOTE])) {
    git(cwd, ['remote', 'set-url', UPSTREAM_REMOTE, upstreamUrl])
  } else {
    git(cwd, ['remote', 'add', UPSTREAM_REMOTE, upstreamUrl])
  }
  // A partial clone (CI checks out with blob:none) must fetch upstream the same way, or git
  // downloads every blob in Orca's history. The filter also makes upstream a promisor remote, so
  // the merge can fetch the blobs it needs later.
  const partial = gitSucceeds(cwd, ['config', '--get', 'remote.origin.promisor'])
  git(cwd, [
    'fetch',
    '--quiet',
    '--no-tags',
    ...(partial ? ['--filter=blob:none'] : []),
    UPSTREAM_REMOTE,
    `+refs/heads/main:${UPSTREAM_MAIN}`,
    `+refs/tags/${tag}:refs/upstream-tags/${tag}`
  ])
  const mergePoint = git(cwd, ['merge-base', `refs/upstream-tags/${tag}^{commit}`, UPSTREAM_MAIN])
  return { tag, version, mergePoint }
}

function recordedMergePoint(cwd) {
  return JSON.parse(readFileSync(join(cwd, UPSTREAM_JSON), 'utf8')).mergePoint
}

function recordUpstream(cwd, version, mergePoint) {
  writeFileSync(join(cwd, UPSTREAM_JSON), `${JSON.stringify({ version, mergePoint }, null, 2)}\n`)
  git(cwd, ['add', UPSTREAM_JSON])
}

// [skip ci]: the push must not start upstream's push-triggered workflows; passero-release is started by hand.
export function mergeUpstream(cwd, { version, mergePoint }) {
  const short = git(cwd, ['rev-parse', '--short', mergePoint])
  if (gitSucceeds(cwd, ['merge-base', '--is-ancestor', mergePoint, 'HEAD'])) {
    if (recordedMergePoint(cwd) === mergePoint) {
      return { state: 'up-to-date', version, mergePoint, sha: git(cwd, ['rev-parse', 'HEAD']) }
    }
    recordUpstream(cwd, version, mergePoint)
    git(cwd, ['commit', '--quiet', '-m', `Record upstream Orca v${version} (${short}) [skip ci]`])
    return { state: 'merged', version, mergePoint, sha: git(cwd, ['rev-parse', 'HEAD']) }
  }
  const merge = spawnSync(
    'git',
    ['merge', '--no-ff', '-m', `Merge upstream Orca v${version} (${short}) [skip ci]`, mergePoint],
    { cwd, encoding: 'utf8' }
  )
  if (merge.status !== 0) {
    const conflicts = git(cwd, ['diff', '--name-only', '--diff-filter=U']).split('\n').filter(Boolean)
    gitSucceeds(cwd, ['merge', '--abort'])
    if (conflicts.length === 0) {
      throw new Error(`git merge of ${mergePoint} failed without conflicts:\n${merge.stdout}${merge.stderr}`)
    }
    return { state: 'conflict', version, mergePoint, short, conflicts }
  }
  recordUpstream(cwd, version, mergePoint)
  git(cwd, ['commit', '--amend', '--no-edit', '--quiet'])
  return { state: 'merged', version, mergePoint, sha: git(cwd, ['rev-parse', 'HEAD']) }
}

function conflictReport({ version, short, conflicts }) {
  return [
    `PASSERO-SYNC-CONFLICT v${version}`,
    '',
    `Merging upstream Orca v${version} (${short}) into main stopped on conflicts in:`,
    '',
    ...conflicts.map((file) => `- \`${file}\``),
    '',
    'Nothing was pushed. Merge it by hand on a branch, run the guard and the tests, then push main.',
    'Leave passero/upstream.json alone: the next sync records this version in it and starts passero-release.',
    ''
  ].join('\n')
}

function writeOutputs(result) {
  if (!process.env.GITHUB_OUTPUT) {
    return
  }
  const lines = ['state', 'version', 'mergePoint', 'sha']
    .filter((key) => result[key])
    .map((key) => `${key}=${result[key]}`)
  appendFileSync(process.env.GITHUB_OUTPUT, `${lines.join('\n')}\n`)
}

function argValue(args, name) {
  const index = args.indexOf(name)
  return index === -1 ? undefined : args[index + 1]
}

function main(args) {
  const cwd = process.cwd()
  const tag = argValue(args, '--tag') ?? latestUpstreamReleaseTag()
  const upstreamUrl = argValue(args, '--upstream') ?? `https://github.com/${UPSTREAM.repo}.git`
  const result = mergeUpstream(cwd, findMergePoint(cwd, { tag, upstreamUrl }))
  writeOutputs(result)
  if (result.state === 'conflict') {
    const report = conflictReport(result)
    if (process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, report)
    }
    console.log(report)
    console.log(`::error::PASSERO-SYNC-CONFLICT v${result.version}: ${result.conflicts.join(', ')}`)
    return 1
  }
  if (result.state === 'up-to-date') {
    console.log(`Upstream Orca v${result.version} (${result.mergePoint}) is already merged; nothing to do.`)
  } else {
    console.log(`Merged upstream Orca v${result.version} (${result.mergePoint}) as ${result.sha}.`)
  }
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2))
}
