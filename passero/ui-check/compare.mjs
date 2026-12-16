#!/usr/bin/env node
// Compares the baseline and ref shots of one UI check run and writes the run's results:
//   <out>/summary/summary.json, <out>/sheets/sheet-<n>.png (baseline | ref | difference, 3 rows each),
//   <out>/report/index.html with every changed, new and gone shot.
// Usage: node passero/ui-check/compare.mjs --baseline <dir> --ref <dir> --out <dir> [--goldens <playwright json>]
//   [--ref-sha <sha>] [--baseline-sha <sha>] [--baseline-tag <tag>] [--run <url>]
// <dir>/<key>/ holds a key's PNGs plus, per driver file, driver-<file>.json and results-<file>-<n>.json from shoot.sh.
import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { PNG } from 'pngjs'

// YIQ color difference per pixel, the measure pixelmatch uses; 0.1 is pixelmatch's default threshold.
const THRESHOLD = 0.1
const MAX_DELTA = 35215 * THRESHOLD * THRESHOLD
// Two runs of one commit on one runner give identical pixels once the drivers pin what varies, so a shot with
// more differing pixels than SAME (about 26 at 1440x900, room for a glyph's antialiasing) is changed; a one-word
// label change is about 0.05%.
const SAME = 0.00002
const SHEET_ROWS = 3
const SHEET_WIDTH = 560
const GAP = 8

const blend = (c, a) => 255 + ((c - 255) * a) / 255

function yiqDelta(a, i, b, j) {
  const r1 = blend(a[i], a[i + 3])
  const g1 = blend(a[i + 1], a[i + 3])
  const b1 = blend(a[i + 2], a[i + 3])
  const r2 = blend(b[j], b[j + 3])
  const g2 = blend(b[j + 1], b[j + 3])
  const b2 = blend(b[j + 2], b[j + 3])
  const y = (r1 - r2) * 0.29889531 + (g1 - g2) * 0.58662247 + (b1 - b2) * 0.11448223
  const iq = (r1 - r2) * 0.59597799 - (g1 - g2) * 0.2741761 - (b1 - b2) * 0.32180189
  const q = (r1 - r2) * 0.21147017 - (g1 - g2) * 0.52261711 + (b1 - b2) * 0.31114694
  return 0.5053 * y * y + 0.299 * iq * iq + 0.1957 * q * q
}

/** Differing pixels over the larger of the two sizes, and an image marking them red on a faded copy of b. */
function diffImages(a, b) {
  const width = Math.max(a.width, b.width)
  const height = Math.max(a.height, b.height)
  const out = new PNG({ width, height })
  let differing = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4
      const inA = x < a.width && y < a.height
      const inB = x < b.width && y < b.height
      const ia = (y * a.width + x) * 4
      const ib = (y * b.width + x) * 4
      const differs = !inA || !inB || yiqDelta(a.data, ia, b.data, ib) > MAX_DELTA
      if (differs) {
        differing++
        out.data.set([255, 0, 0, 255], o)
      } else {
        const gray = blend(
          b.data[ib] * 0.29889531 + b.data[ib + 1] * 0.58662247 + b.data[ib + 2] * 0.11448223,
          25
        )
        out.data.set([gray, gray, gray, 255], o)
      }
    }
  }
  return { ratio: differing / (width * height), image: out }
}

function statusOf(ratio) {
  return ratio < SAME ? 'same' : 'changed'
}

const readPng = (file) => PNG.sync.read(fs.readFileSync(file))
const readJson = (file) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null)
const pngsIn = (dir) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.png'))
        .sort()
    : []
const keysIn = (dir) =>
  fs.existsSync(dir)
    ? fs.readdirSync(dir).filter((k) => fs.statSync(path.join(dir, k)).isDirectory())
    : []

// Box-average downscale to SHEET_WIDTH, keeping the aspect ratio.
function scale(png) {
  const f = png.width / SHEET_WIDTH
  const h = Math.max(1, Math.round(png.height / f))
  const out = new PNG({ width: SHEET_WIDTH, height: h })
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < SHEET_WIDTH; x++) {
      const x0 = Math.floor(x * f)
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * f))
      const y0 = Math.floor(y * f)
      const y1 = Math.max(y0 + 1, Math.floor((y + 1) * f))
      const sum = [0, 0, 0, 0]
      let n = 0
      for (let yy = y0; yy < Math.min(y1, png.height); yy++) {
        for (let xx = x0; xx < Math.min(x1, png.width); xx++) {
          const i = (yy * png.width + xx) * 4
          for (let c = 0; c < 4; c++) {
            sum[c] += png.data[i + c]
          }
          n++
        }
      }
      out.data.set(
        sum.map((v) => (n ? Math.round(v / n) : 0)),
        (y * SHEET_WIDTH + x) * 4
      )
    }
  }
  return out
}

function writeSheet(file, rows) {
  const scaled = rows.map((images) => images.map(scale))
  const width = 3 * SHEET_WIDTH + 2 * GAP
  const height = scaled.reduce((sum, row) => sum + Math.max(...row.map((i) => i.height)) + GAP, 0)
  const sheet = new PNG({ width, height })
  sheet.data.fill(255)
  let top = 0
  for (const row of scaled) {
    row.forEach((img, col) =>
      PNG.bitblt(img, sheet, 0, 0, img.width, img.height, col * (SHEET_WIDTH + GAP), top)
    )
    top += Math.max(...row.map((i) => i.height)) + GAP
  }
  fs.writeFileSync(file, PNG.sync.write(sheet))
}

/** One driver's state from its shoot.sh records: failed, skipped (every test skipped) or passed. */
function driverState(key, dir) {
  const files = fs.existsSync(dir) ? fs.readdirSync(dir) : []
  const read = (pattern) =>
    files.filter((f) => pattern.test(f)).map((f) => readJson(path.join(dir, f)))
  const runs = read(/^driver-.*\.json$/)
  const results = read(/^results-.*\.json$/)
  if (runs.length === 0) {
    return { key, state: 'failed', note: 'the driver did not run' }
  }
  const exit = runs.find((r) => r.exit !== 0)?.exit ?? 0
  const tests = []
  const walk = (suite) => {
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        const last = t.results?.at(-1)
        tests.push({
          title: spec.title,
          status: last?.status ?? 'skipped',
          error: last?.error?.message
        })
      }
    }
    for (const child of suite.suites ?? []) {
      walk(child)
    }
  }
  for (const suite of results.flatMap((r) => r?.suites ?? [])) {
    walk(suite)
  }
  const failed = tests.filter((t) => t.status !== 'passed' && t.status !== 'skipped')
  const skipped = tests.filter((t) => t.status === 'skipped')
  const firstLine = (text) => (text ?? '').split('\n').find((l) => l.trim()) ?? ''
  if (exit !== 0 || failed.length > 0) {
    const why = failed.map((t) => `${t.title}: ${firstLine(t.error)}`.slice(0, 300)).join('; ')
    return { key, state: 'failed', note: why || `exit ${exit}, see run-*.log` }
  }
  if (tests.length > 0 && skipped.length === tests.length) {
    return { key, state: 'skipped', note: skipped.map((t) => t.title).join('; ') }
  }
  const note = skipped.length ? `skipped: ${skipped.map((t) => t.title).join('; ')}` : undefined
  return { key, state: 'passed', ...(note ? { note } : {}) }
}

function goldenCounts(file) {
  const report = readJson(file)
  if (!report) {
    return { passed: 0, failed: [{ title: 'golden run left no results', file: '' }], skipped: 0 }
  }
  const counts = { passed: 0, failed: [], skipped: 0 }
  const walk = (suite) => {
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        const status = t.results?.at(-1)?.status ?? 'skipped'
        if (status === 'passed') {
          counts.passed++
        } else if (status === 'skipped') {
          counts.skipped++
        } else {
          counts.failed.push({ title: spec.title, file: spec.file })
        }
      }
    }
    for (const child of suite.suites ?? []) {
      walk(child)
    }
  }
  for (const suite of report.suites ?? []) {
    walk(suite)
  }
  return counts
}

const escapeHtml = (s) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]
  )

function writeReport(dir, rows) {
  const cell = (src) => (src ? `<td><a href="${src}"><img src="${src}"></a></td>` : '<td></td>')
  const body = rows
    .map(
      (r) =>
        `<tr><th colspan="3">${escapeHtml(`${r.key} ${r.name} · ${r.status}${r.ratio === undefined ? '' : ` ${r.ratio}`}`)}<br>${escapeHtml(r.state ?? '')}</th></tr>` +
        `<tr>${cell(r.baseline)}${cell(r.ref)}${cell(r.diff)}</tr>`
    )
    .join('\n')
  const html = `<!doctype html><meta charset="utf-8"><title>Passero UI check</title>
<style>body{font:14px system-ui;margin:16px}table{border-collapse:collapse;width:100%}th{text-align:left;padding:12px 4px 4px}td{width:33%;padding:2px;vertical-align:top}img{width:100%;border:1px solid #ccc}</style>
<p>Columns: baseline, ref, difference (red). Rows: changed, new, gone.</p>
<table>${body}</table>\n`
  fs.writeFileSync(path.join(dir, 'index.html'), html)
}

function main() {
  const { values } = parseArgs({
    options: {
      baseline: { type: 'string' },
      ref: { type: 'string' },
      out: { type: 'string' },
      goldens: { type: 'string' },
      'ref-sha': { type: 'string', default: '' },
      'baseline-sha': { type: 'string', default: '' },
      'baseline-tag': { type: 'string', default: '' },
      run: { type: 'string', default: '' }
    }
  })
  const states = JSON.parse(
    fs.readFileSync(
      path.join(path.dirname(new URL(import.meta.url).pathname), 'states.json'),
      'utf8'
    )
  )
  const out = values.out
  for (const sub of ['summary', 'sheets', 'report']) {
    fs.mkdirSync(path.join(out, sub), { recursive: true })
  }
  const keys = [...new Set([...keysIn(values.ref), ...keysIn(values.baseline)])].sort()
  const drivers = []
  const rows = []
  for (const key of keys) {
    const refDir = path.join(values.ref, key)
    const baseDir = path.join(values.baseline, key)
    const driver = driverState(key, refDir)
    const baseDriver = driverState(key, baseDir)
    if (baseDriver.state === 'failed') {
      driver.note = [driver.note, `baseline run failed: ${baseDriver.note}`]
        .filter(Boolean)
        .join('; ')
    }
    drivers.push(driver)
    const refShots = pngsIn(refDir)
    const baseShots = pngsIn(baseDir)
    const reportDir = path.join(out, 'report', key)
    fs.mkdirSync(reportDir, { recursive: true })
    for (const name of [...new Set([...refShots, ...baseShots])].sort()) {
      const row = { key, name, state: states[key]?.[name] }
      const inRef = refShots.includes(name)
      const inBase = baseShots.includes(name)
      if (inRef) {
        fs.copyFileSync(path.join(refDir, name), path.join(reportDir, `ref-${name}`))
        row.ref = `${key}/ref-${name}`
      }
      if (inBase) {
        fs.copyFileSync(path.join(baseDir, name), path.join(reportDir, `baseline-${name}`))
        row.baseline = `${key}/baseline-${name}`
      }
      if (inRef && inBase) {
        const a = readPng(path.join(baseDir, name))
        const b = readPng(path.join(refDir, name))
        const { ratio, image } = diffImages(a, b)
        row.ratio = Number(ratio.toFixed(5))
        row.status = statusOf(ratio)
        if (row.status !== 'same') {
          fs.writeFileSync(path.join(reportDir, `diff-${name}`), PNG.sync.write(image))
          row.diff = `${key}/diff-${name}`
          row.images = [a, b, image]
        }
      } else {
        row.status = inRef ? 'new' : 'gone'
      }
      rows.push(row)
    }
  }

  const changed = rows.filter((r) => r.status === 'changed')
  changed.forEach((r, i) => {
    r.sheet = `sheet-${Math.floor(i / SHEET_ROWS) + 1}.png`
  })
  for (let start = 0; start < changed.length; start += SHEET_ROWS) {
    const group = changed.slice(start, start + SHEET_ROWS)
    writeSheet(
      path.join(out, 'sheets', group[0].sheet),
      group.map((r) => r.images)
    )
  }
  const order = ['changed', 'new', 'gone']
  writeReport(
    path.join(out, 'report'),
    rows
      .filter((r) => r.status !== 'same')
      .sort(
        (x, y) =>
          order.indexOf(x.status) - order.indexOf(y.status) || (y.ratio ?? 0) - (x.ratio ?? 0)
      )
  )

  const counts = Object.fromEntries(
    ['same', 'changed', 'new', 'gone'].map((s) => [s, rows.filter((r) => r.status === s).length])
  )
  const pick = (r, ...fields) =>
    Object.fromEntries(fields.filter((f) => r[f] !== undefined).map((f) => [f, r[f]]))
  const summary = {
    ref: values['ref-sha'],
    baseline: values['baseline-sha'],
    baselineTag: values['baseline-tag'],
    run: values.run,
    drivers,
    screenshots: {
      counts,
      changed: changed.map((r) => pick(r, 'key', 'name', 'state', 'ratio', 'sheet')),
      new: rows.filter((r) => r.status === 'new').map((r) => pick(r, 'key', 'name', 'state')),
      gone: rows.filter((r) => r.status === 'gone').map((r) => pick(r, 'key', 'name', 'state'))
    },
    goldens: values.goldens ? goldenCounts(values.goldens) : { passed: 0, failed: [], skipped: 0 }
  }
  const failedDrivers = drivers.filter((d) => d.state === 'failed')
  const failed = failedDrivers.length + summary.goldens.failed.length
  summary.description = `${counts.changed} changed, ${counts.new} new, ${counts.gone ? `${counts.gone} gone, ` : ''}${failed} failed`
  summary.failures = [
    ...failedDrivers.map((d) => `driver ${d.key}`),
    ...summary.goldens.failed.map((g) => `golden ${g.title}`)
  ]
  fs.writeFileSync(
    path.join(out, 'summary', 'summary.json'),
    `${JSON.stringify(summary, null, 2)}\n`
  )
  console.log(summary.description)
  for (const r of rows.filter((x) => x.status !== 'same')) {
    console.log(`${r.status}\t${r.key}\t${r.name}\t${r.ratio ?? ''}`)
  }
}

main()
