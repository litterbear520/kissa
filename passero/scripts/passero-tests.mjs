#!/usr/bin/env node
// Runs every test Passero added or changed since the upstream merge point.
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, matchesGlob } from 'node:path'
import { pathToFileURL } from 'node:url'

const NODE_TESTS = 'passero/**/*.test.mjs'
const UNIT_FILES = 'config/scripts/ci/unit-selection/dependency-graph/ci-unit-files.mjs'
const VITEST = ['node_modules/vitest/vitest.mjs', 'run', '--config', 'config/vitest.config.ts']
const TEST_FILE = /\.test\.[cm]?[jt]sx?$/

export function planTests(changedFiles, isUnitFile) {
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

function changedFiles(root) {
  const { mergePoint } = JSON.parse(readFileSync(join(root, 'passero', 'upstream.json'), 'utf8'))
  const args = ['diff', '--name-only', '--no-renames', '--diff-filter=d', mergePoint, 'HEAD']
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean)
}

function run(root, args) {
  console.log(`\n$ node ${args.join(' ')}`)
  return spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' }).status === 0
}

async function main(root) {
  const { discoverUnitFiles } = await import(pathToFileURL(join(root, UNIT_FILES)).href)
  const unitFiles = new Set(discoverUnitFiles(root))
  const plan = planTests(changedFiles(root), (file) => unitFiles.has(file))
  console.log(`node --test, ${plan.node.length} files:\n  ${plan.node.join('\n  ')}`)
  console.log(`vitest, ${plan.vitest.length} files:\n  ${plan.vitest.join('\n  ')}`)
  if (plan.unrun.length > 0) {
    console.error(
      `::error::No runner here collects these test files:\n  ${plan.unrun.join('\n  ')}`
    )
  }
  const nodePassed = plan.node.length === 0 || run(root, ['--test', ...plan.node])
  const vitestPassed = plan.vitest.length === 0 || run(root, [...VITEST, ...plan.vitest])
  return nodePassed && vitestPassed && plan.unrun.length === 0 ? 0 : 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(await main(process.cwd()))
}
