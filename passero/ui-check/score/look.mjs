// Check 1: each app screen against its prototype screen, with the calibration that makes the threshold auditable.
import fs from 'node:fs'
import path from 'node:path'
import { loadGray, ssim } from './ssim.mjs'
import { table, f3 } from './table.mjs'
import { LOOK } from './thresholds.mjs'

/** Prototype screens with nothing to compare: 25 is a blank page in the prototype. */
const UNPAIRED = new Set(['25-ws-page'])
const WIDTH = 1440
const HEIGHT = 900

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}

export function scoreLook(protoDir, appDir) {
  const out = []
  const protoNames = fs
    .readdirSync(protoDir)
    .filter((f) => /^\d\d-.*\.png$/.test(f))
    .map((f) => f.replace(/\.png$/, ''))
    .sort()
  const appNames = new Set(
    fs
      .readdirSync(appDir)
      .filter((f) => /^passero-\d\d-.*\.png$/.test(f))
      .map((f) => f.replace(/^passero-|\.png$/g, ''))
  )
  const sizeErrors = []
  const load = (file) => {
    const img = loadGray(file)
    if (img.width !== WIDTH || img.height !== HEIGHT) {
      sizeErrors.push(`${file}: ${img.width}x${img.height}, want ${WIDTH}x${HEIGHT}`)
    }
    return img
  }
  const proto = new Map(protoNames.map((n) => [n, load(path.join(protoDir, `${n}.png`))]))
  const sameSize = (a, b) => a.w === b.w && a.h === b.h

  // Calibration: a shot against itself, and every pair of different prototype screens.
  const cross = new Map(protoNames.map((n) => [n, []]))
  const crossWhole = []
  const crossWorst = []
  for (let i = 0; i < protoNames.length; i++) {
    for (let j = i + 1; j < protoNames.length; j++) {
      const a = proto.get(protoNames[i])
      const b = proto.get(protoNames[j])
      if (!sameSize(a, b)) {
        continue
      }
      const r = ssim(a, b)
      crossWhole.push(r.whole)
      crossWorst.push(r.worst.ssim)
      cross.get(protoNames[i]).push({ other: protoNames[j], ...r })
      cross.get(protoNames[j]).push({ other: protoNames[i], ...r })
    }
  }
  const self = protoNames.map((n) => ssim(proto.get(n), proto.get(n)).whole)
  const maxPair = crossWhole.length ? Math.max(...crossWhole) : Number.NaN
  const maxPairAt = [...cross.entries()]
    .flatMap(([n, list]) => list.map((c) => [n, c]))
    .find(([, c]) => c.whole === maxPair)
  out.push('Calibration (prototype screens only)')
  out.push(
    table([
      ['measure', 'value'],
      ['self SSIM, min over screens (sanity, want 1.000)', f3(Math.min(...self))],
      ['prototype screens', protoNames.length],
      ['pairs of different screens', crossWhole.length],
      [
        'cross-screen whole SSIM max',
        `${f3(maxPair)}${maxPairAt ? ` (${maxPairAt[0]} vs ${maxPairAt[1].other})` : ''}`
      ],
      ['cross-screen whole SSIM median', f3(median(crossWhole))],
      ['cross-screen worst-tile SSIM max', f3(Math.max(...crossWorst))],
      ['cross-screen worst-tile SSIM median', f3(median(crossWorst))]
    ])
  )

  const rows = [
    [
      'screen',
      'whole',
      'worst tile',
      'tile (col,row)',
      'nearest other proto',
      'its whole',
      'app best other',
      'own margin',
      'verdict'
    ]
  ]
  let failed = 0
  for (const name of protoNames) {
    if (UNPAIRED.has(name)) {
      rows.push([name, '-', '-', '-', '-', '-', '-', '-', 'unpaired'])
      continue
    }
    if (!appNames.has(name)) {
      rows.push([name, '-', '-', '-', '-', '-', '-', '-', 'FAIL missing in app'])
      failed++
      continue
    }
    const app = load(path.join(appDir, `passero-${name}.png`))
    if (!sameSize(app, proto.get(name))) {
      rows.push([name, '-', '-', '-', '-', '-', '-', '-', 'FAIL size'])
      failed++
      continue
    }
    const r = ssim(proto.get(name), app)
    // The blank unpaired screens would be everyone's nearest match; they are left out of both columns.
    const nearest = cross
      .get(name)
      .filter((c) => !UNPAIRED.has(c.other))
      .reduce((m, c) => (!m || c.whole > m.whole ? c : m), null)
    // Own-screen guard: the app shot must be at least as close to its own prototype as to any other one.
    let best = null
    for (const other of protoNames) {
      if (other !== name && !UNPAIRED.has(other) && sameSize(proto.get(other), app)) {
        const s = ssim(proto.get(other), app).whole
        if (!best || s > best.whole) {
          best = { name: other, whole: s }
        }
      }
    }
    const margin = best ? r.whole - best.whole : Infinity
    const why = [
      r.whole < LOOK.wholeMin && 'whole',
      r.worst.ssim < LOOK.tileMin && 'tile',
      LOOK.ownScreenGuard && margin < 0 && 'guard'
    ].filter(Boolean)
    if (why.length) {
      failed++
    }
    rows.push([
      name,
      f3(r.whole),
      f3(r.worst.ssim),
      `${r.worst.col},${r.worst.row}`,
      nearest?.other ?? '-',
      f3(nearest?.whole),
      best ? `${best.name} ${f3(best.whole)}` : '-',
      `${margin >= 0 ? '+' : ''}${f3(margin)}`,
      why.length ? `FAIL ${why.join('+')}` : 'pass'
    ])
  }
  for (const name of [...appNames].filter((n) => !proto.has(n)).sort()) {
    rows.push([name, '-', '-', '-', '-', '-', '-', '-', 'unpaired (no prototype)'])
  }
  out.push('')
  out.push(
    `Per screen (grayscale, 4x area downscale, 11x11 Gaussian SSIM; tiles 4 cols x 3 rows; ` +
      `pass: whole >= ${LOOK.wholeMin}, worst tile >= ${LOOK.tileMin}${
        LOOK.ownScreenGuard
          ? ', own margin >= 0 (own whole minus the best other prototype, 25 left out))'
          : ')'
      }`
  )
  out.push(table(rows))
  for (const e of sizeErrors) {
    out.push(`SIZE ERROR ${e}`)
  }
  const scored = rows.length - 1 - rows.filter((r) => r.at(-1).startsWith('unpaired')).length
  const missing = rows.filter((r) => r.at(-1) === 'FAIL missing in app').length
  const pass = failed === 0 && sizeErrors.length === 0 && scored > 0
  out.push(
    `CHECK 1 looks-like-prototype: ${pass ? 'PASS' : 'FAIL'} ` +
      `(${failed} of ${scored} screens fail (${missing} missing in app), ${sizeErrors.length} size errors)`
  )
  return { text: out.join('\n'), pass }
}
