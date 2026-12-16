#!/usr/bin/env node
// Usage: node passero/ui-check/score/index.mjs <prototype shots> <app shots> <audit dir> [<prototype text scans>]
// <audit dir> holds one <screen>.json per screen from drivers/home-audit.spec.ts.
// Prints the three checks of the Router/Projects redesign and exits 1 when any of them fails.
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
const screens = fs
  .readdirSync(auditDir)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => JSON.parse(fs.readFileSync(path.join(auditDir, f), 'utf8')))
const audit = { screens, seconds: screens.reduce((n, s) => n + (s.seconds ?? 0), 0) }
const protoScan = scanDir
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
