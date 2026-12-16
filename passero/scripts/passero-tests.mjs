#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, matchesGlob, relative } from 'node:path'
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

// node --test loads this module as a reporter: one line per failed test, naming its file.
export default async function* failedTestFiles(source) {
  for await (const { type, data } of source) {
    if (type === 'test:fail' && data.file && !data.todo) {
      yield `${data.file}\n`
    }
  }
}

function readLines(path) {
  return existsSync(path) ? readFileSync(path, 'utf8').split('\n').filter(Boolean) : []
}

function readVitestFailures(path) {
  if (!existsSync(path)) {
    return []
  }
  const { testResults = [] } = JSON.parse(readFileSync(path, 'utf8'))
  return testResults.filter(({ status }) => status === 'failed').map(({ name }) => name)
}

// Returns the failed test files, or the command itself when it failed without naming a file.
function run(root, args, readFailures) {
  console.log(`\n$ node ${args.join(' ')}`)
  if (spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' }).status === 0) {
    return []
  }
  const files = [...new Set(readFailures().map((file) => relative(root, file)))].sort()
  return files.length > 0 ? files : [`node ${args[0]}`]
}

function report(title, failures) {
  const text = [title, '', ...failures.map((failure) => `- \`${failure}\``), ''].join('\n')
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, text)
  }
  console.log(`\n${text}`)
  console.log(`::error::${title}: ${failures.join(', ')}`)
}

async function main(root, args) {
  const titleAt = args.indexOf('--failure-title')
  const title = titleAt === -1 ? 'Passero tests failed' : args[titleAt + 1]
  const { discoverUnitFiles } = await import(pathToFileURL(join(root, UNIT_FILES)).href)
  const unitFiles = new Set(discoverUnitFiles(root))
  const plan = planTests(filesChangedSinceMergePoint(root), (file) => unitFiles.has(file))
  console.log(`node --test, ${plan.node.length} files:\n  ${plan.node.join('\n  ')}`)
  console.log(`vitest, ${plan.vitest.length} files:\n  ${plan.vitest.join('\n  ')}`)
  for (const file of plan.unrun) {
    console.error(`::error file=${file}::No runner in passero-tests.mjs collects this test file`)
  }
  const out = mkdtempSync(join(tmpdir(), 'passero-tests-'))
  try {
    const nodeFailed = join(out, 'node-failed.txt')
    const vitestJson = join(out, 'vitest.json')
    const failures = [
      ...(plan.node.length === 0
        ? []
        : run(
            root,
            [
              '--test',
              '--test-reporter=spec',
              '--test-reporter-destination=stdout',
              `--test-reporter=${import.meta.url}`,
              `--test-reporter-destination=${nodeFailed}`,
              ...plan.node
            ],
            () => readLines(nodeFailed)
          )),
      ...(plan.vitest.length === 0
        ? []
        : run(
            root,
            [
              ...VITEST,
              '--reporter=default',
              '--reporter=json',
              `--outputFile.json=${vitestJson}`,
              ...plan.vitest
            ],
            () => readVitestFailures(vitestJson)
          )),
      ...plan.unrun.map((file) => `${file} (no runner collects it)`)
    ]
    if (failures.length === 0) {
      return 0
    }
    report(title, failures)
    return 1
  } finally {
    rmSync(out, { recursive: true, force: true })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(await main(process.cwd(), process.argv.slice(2)))
}
