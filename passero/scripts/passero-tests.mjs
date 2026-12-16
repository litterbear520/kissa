#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, matchesGlob } from 'node:path'
import { pathToFileURL } from 'node:url'

const NODE_TESTS = 'passero/**/*.test.mjs'
const UNIT_FILES = 'config/scripts/ci/unit-selection/dependency-graph/ci-unit-files.mjs'
const VITEST = ['node_modules/vitest/vitest.mjs', 'run', '--config', 'config/vitest.config.ts']
const TEST_FILE = /\.test\.[cm]?[jt]sx?$/

export function planTests(changedFiles, isUnitFile) {
  /** @type {Record<'node' | 'vitest' | 'unrun', string[]>} */
  const plan = { node: [], vitest: [], unrun: [] }
  for (const file of changedFiles.filter((file) => TEST_FILE.test(file)).sort()) {
    if (matchesGlob(file, NODE_TESTS)) {
      plan.node.push(file)
    } else if (isUnitFile(file)) {
      plan.vitest.push(file)
    } else {
      plan.unrun.push(file)
    }
  }
  return plan
}

const UPSTREAM_MERGE = /^Merge upstream Orca v\S+ \(([0-9a-f]+)\)/

// A merge by hand comes before the sync records its merge point in passero/upstream.json.
function newestMergedUpstream(root) {
  const { mergePoint } = JSON.parse(readFileSync(join(root, 'passero', 'upstream.json'), 'utf8'))
  const args = ['log', '--first-parent', '--merges', '--format=%P%x09%s', `${mergePoint}..HEAD`]
  for (const line of execFileSync('git', args, { cwd: root, encoding: 'utf8' }).split('\n')) {
    const [parents = '', subject = ''] = line.split('\t')
    const merged = parents.split(' ')[1] ?? ''
    const short = UPSTREAM_MERGE.exec(subject)?.[1]
    if (short && merged.startsWith(short)) {
      // A branch older than the recorded merge point reaches an earlier upstream merge first.
      const newer =
        spawnSync('git', ['merge-base', '--is-ancestor', mergePoint, merged], { cwd: root })
          .status === 0
      return newer ? merged : mergePoint
    }
  }
  return mergePoint
}

export function filesChangedSinceMergePoint(root) {
  const base = newestMergedUpstream(root)
  const args = ['diff', '--name-only', '-z', '--no-renames', '--diff-filter=d', base, 'HEAD']
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean)
}

function run(root, args) {
  console.log(`\n$ node ${args.join(' ')}`)
  return spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' }).status === 0
}

async function main(root) {
  const { discoverUnitFiles } = await import(pathToFileURL(join(root, UNIT_FILES)).href)
  const unitFiles = new Set(discoverUnitFiles(root))
  const plan = planTests(filesChangedSinceMergePoint(root), (file) => unitFiles.has(file))
  console.log(`node --test, ${plan.node.length} files:\n  ${plan.node.join('\n  ')}`)
  console.log(`vitest, ${plan.vitest.length} files:\n  ${plan.vitest.join('\n  ')}`)
  for (const file of plan.unrun) {
    console.error(`::error file=${file}::No runner in passero-tests.mjs collects this test file`)
  }
  const nodePassed = plan.node.length === 0 || run(root, ['--test', ...plan.node])
  const vitestPassed = plan.vitest.length === 0 || run(root, [...VITEST, ...plan.vitest])
  return nodePassed && vitestPassed && plan.unrun.length === 0 ? 0 : 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(await main(process.cwd()))
}
