#!/usr/bin/env node
// Usage: node passero/ui-check/score/index.mjs <prototype shots> <app shots> <audit dir> [<prototype text scans>]
// <audit dir> holds one <screen>.json per screen from drivers/home-audit.spec.ts.
// Prints the three checks of the Router/Projects redesign and exits 1 when any of them fails.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { scoreLook } from './look.mjs'
import { scoreGray } from './gray.mjs'
import { scoreControls } from './controls.mjs'

const [protoDir, appDir, auditDir, scanDir] = process.argv.slice(2)
if (!protoDir || !appDir || !auditDir) {
  console.error(
    'usage: index.mjs <prototype shots> <app shots> <audit dir> [<prototype text scans>]'
  )
  process.exit(2)
}
const repo = new URL('../../../', import.meta.url).pathname
// A screen may come in two parts (<name>@0.json, <name>@1.json) when score.sh resumed it in a fresh app.
const parts = new Map()
for (const f of fs.readdirSync(auditDir).filter((x) => x.endsWith('.json'))) {
  const part = JSON.parse(fs.readFileSync(path.join(auditDir, f), 'utf8'))
  parts.set(
    part.name,
    [...(parts.get(part.name) ?? []), part].sort((a, b) => a.from - b.from)
  )
}
const screens = [...parts.keys()].sort().map((name) => {
  const [head, ...rest] = parts.get(name)
  if (head.missing || head.crashed || rest.some((p) => p.crashed)) {
    return { ...head, crashed: head.crashed || rest.some((p) => p.crashed) }
  }
  return {
    ...head,
    resumes: rest.map((p) => p.controls[0]?.name ?? '?'),
    seconds: [head, ...rest].reduce((n, p) => n + (p.seconds ?? 0), 0),
    idle: {
      domAt: Object.assign({}, ...[head, ...rest].map((p) => p.idle.domAt)),
      keys: [...new Set([head, ...rest].flatMap((p) => p.idle.keys))],
      main: [...new Set([head, ...rest].flatMap((p) => p.idle.main))]
    },
    controls: [head, ...rest].flatMap((p) => p.controls)
  }
})
const audit = { screens, seconds: screens.reduce((n, s) => n + (s.seconds ?? 0), 0) }
const protoScan =
  scanDir && fs.existsSync(scanDir)
    ? Object.fromEntries(
        fs
          .readdirSync(scanDir)
          .filter((f) => f.endsWith('.json'))
          .map((f) => [
            f.replace(/\.json$/, ''),
            JSON.parse(JSON.parse(fs.readFileSync(path.join(scanDir, f), 'utf8')))
          ])
      )
    : null

// The rules were frozen before any app fix: these hashes make a later edit to them visible in every run's output.
const git = (...args) => {
  try {
    return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim()
  } catch {
    return '?'
  }
}
const rulesFile = 'passero/ui-check/score/thresholds.mjs'
console.log(
  `Rules: ${rulesFile} blob ${git('hash-object', rulesFile)} (committed ${git('rev-parse', `HEAD:${rulesFile}`)}); ` +
    `last commit touching passero/ui-check/score/: ${git('log', '-1', '--format=%h %s', '--', 'passero/ui-check/score/')}; ` +
    `uncommitted edits in score/ or drivers/: ${git('status', '--porcelain', '--', 'passero/ui-check/score', 'passero/ui-check/drivers') || 'none'}`
)
console.log(`App: ${git('log', '-1', '--format=%h %s')}`)

const checks = [
  ['1. Looks like the prototype', () => scoreLook(protoDir, appDir)],
  ['2. Gray explanatory text', () => scoreGray(audit, protoScan, repo)],
  ['3. Controls that do nothing', () => scoreControls(audit)]
]
const verdicts = []
for (const [title, run] of checks) {
  console.log(`\n===== ${title} =====`)
  const r = run()
  console.log(r.text)
  verdicts.push(r.text.split('\n').at(-1))
  if (!r.pass) {
    process.exitCode = 1
  }
}
console.log(
  `\n===== Summary (${screens.length} audited screens, ${audit.seconds} s inside the screens) =====`
)
console.log(verdicts.join('\n'))
