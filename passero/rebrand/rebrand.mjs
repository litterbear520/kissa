#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkHomeNames, findRetiredNames } from './home-names.mjs'
import { decodePng, sha256 } from './images.mjs'
import { HOME_NAME_ALLOW, ICON_DIR, ICON_FILES, ICON_SOURCES, LEFTOVERS, RETIRED_HOME_NAMES, RULES } from './rules.mjs'

const SKIPPED_DIRS = new Set(['.git', 'node_modules', 'out', 'dist', '.build', 'target', '.worktrees'])

function listFiles(root, topDirs) {
  const files = []
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!SKIPPED_DIRS.has(entry.name)) walk(join(dir, entry.name))
      } else if (entry.isFile()) {
        files.push(relative(root, join(dir, entry.name)).split(sep).join('/'))
      }
    }
  }
  for (const top of topDirs) if (existsSync(join(root, top))) walk(join(root, top))
  return files
}

// Supports **, *, ? and {a,b}; path.matchesGlob recompiles per call and is ~100x slower here.
function globToRegExp(glob) {
  let source = ''
  let braces = 0
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]
    if (c === '*' && glob[i + 1] === '*') {
      i++
      if (glob[i + 1] === '/') {
        i++
        source += '(?:.*/)?'
      } else {
        source += '.*'
      }
    } else if (c === '*') source += '[^/]*'
    else if (c === '?') source += '[^/]'
    else if (c === '{') (braces++, (source += '(?:'))
    else if (c === '}') (braces--, (source += ')'))
    else if (c === ',' && braces > 0) source += '|'
    else source += c.replace(/[.+^$()|[\]\\]/, '\\$&')
  }
  return new RegExp(`^${source}$`)
}

const isGlob = (pattern) => /[*?{!]/.test(pattern)

function fileSelector(patterns) {
  if (!patterns.some(isGlob)) {
    const paths = new Set(patterns)
    return { paths, selects: (file) => paths.has(file) }
  }
  const includePatterns = patterns.filter((p) => !p.startsWith('!'))
  const includes = includePatterns.map(globToRegExp)
  const excludes = patterns.filter((p) => p.startsWith('!')).map((p) => globToRegExp(p.slice(1)))
  return {
    paths: null,
    topDirs: includePatterns.map((p) => (isGlob(p.split('/')[0]) ? '.' : p.split('/')[0])),
    selects: (file) => includes.some((re) => re.test(file)) && !excludes.some((re) => re.test(file))
  }
}

function candidateFiles(root, selectors) {
  const files = new Set(selectors.flatMap((s) => (s.paths ? [...s.paths] : [])))
  const topDirs = new Set(selectors.flatMap((s) => s.topDirs ?? []))
  for (const file of listFiles(root, topDirs)) files.add(file)
  return [...files].sort()
}

function readText(root, file) {
  try {
    return readFileSync(join(root, file), 'utf8')
  } catch {
    return null
  }
}

function findMatches(text, find) {
  const matches = []
  if (typeof find === 'string') {
    for (let at = text.indexOf(find); at !== -1; at = text.indexOf(find, at + find.length)) {
      matches.push(at)
    }
  } else {
    for (const match of text.matchAll(find)) matches.push(match.index)
  }
  return matches
}

function replaceAll(text, { find, replace }) {
  if (typeof find === 'string') return text.split(find).join(replace)
  return text.replace(find, typeof replace === 'function' ? replace : () => replace)
}

// A Windows checkout turns LF into CRLF in files .gitattributes does not pin, such as the NSIS scripts.
function forLineEndings(rule, text) {
  if (typeof rule.find !== 'string' || !rule.find.includes('\n') || !text.includes('\r\n')) return rule
  const crlf = (value) => (typeof value === 'string' ? value.replaceAll('\n', '\r\n') : value)
  return { ...rule, find: crlf(rule.find), replace: crlf(rule.replace) }
}

const lineOf = (text, index) => text.slice(0, index).split('\n').length
const meets = (expect, found) => ('exact' in expect ? found === expect.exact : found >= expect.min)
const describe = (expect) => ('exact' in expect ? `${expect.exact}` : `>=${expect.min}`)

export function runRules(root, rules = RULES) {
  const selectors = rules.map((rule) => fileSelector(rule.files))
  const results = rules.map((rule) => ({ rule, found: 0, sites: [], missing: [] }))
  const rewritten = new Map()
  for (const file of candidateFiles(root, selectors)) {
    const ruleIndexes = rules.flatMap((_, i) => (selectors[i].selects(file) ? [i] : []))
    if (ruleIndexes.length === 0) continue
    const original = readText(root, file)
    if (original === null) {
      for (const i of ruleIndexes) results[i].missing.push(file)
      continue
    }
    let text = original
    for (const i of ruleIndexes) {
      const rule = forLineEndings(rules[i], text)
      const matches = findMatches(text, rule.find)
      if (matches.length === 0) continue
      results[i].found += matches.length
      for (const index of matches) results[i].sites.push(`${file}:${lineOf(text, index)}`)
      text = replaceAll(text, rule)
    }
    if (text !== original) rewritten.set(file, text)
  }
  for (const result of results) result.ok = meets(result.rule.expect, result.found)
  return { results, rewritten }
}

export function iconSourceProblems(root) {
  const problems = []
  for (const { kit, size } of ICON_SOURCES) {
    const file = `${ICON_DIR}/${basename(kit)}`
    if (!existsSync(join(root, file))) {
      problems.push(`${file} is missing; run node passero/scripts/import-icons.mjs <brand kit>`)
      continue
    }
    if (size === undefined) continue
    try {
      const { width, height } = decodePng(readFileSync(join(root, file)))
      if (width !== size || height !== size) problems.push(`${file} is ${width}x${height}, not ${size}x${size}`)
    } catch (error) {
      problems.push(`${file}: ${error.message}`)
    }
  }
  return problems
}

export function runFiles(root, files = ICON_FILES) {
  return files.map((entry) => {
    const path = join(root, entry.target)
    const found = existsSync(path) ? sha256(readFileSync(path)) : null
    return { entry, found, ok: found === entry.upstreamSha256 }
  })
}

export function writeIconFiles(root, files = ICON_FILES) {
  const icon = (name) => readFileSync(join(root, ICON_DIR, name))
  for (const entry of files) writeFileSync(join(root, entry.target), entry.make(icon))
}

export function findLeftovers(root, leftovers = LEFTOVERS) {
  const selectors = leftovers.map((leftover) => fileSelector(leftover.files))
  const results = leftovers.map((leftover) => ({ leftover, hits: [], usedAllow: new Set() }))
  for (const file of candidateFiles(root, selectors)) {
    const indexes = leftovers.flatMap((_, i) => (selectors[i].selects(file) ? [i] : []))
    if (indexes.length === 0) continue
    const text = readText(root, file)
    if (text === null) continue
    for (const i of indexes) {
      const { pattern, allow } = leftovers[i]
      if (!pattern.test(text)) continue
      if (allow.some((entry) => entry.file === file)) {
        results[i].usedAllow.add(file)
        continue
      }
      const lines = text.split('\n')
      const hitLines = lines.flatMap((line, n) => (pattern.test(line) ? [n] : []))
      if (hitLines.length === 0) results[i].hits.push(`${file}: (match spans lines)`)
      for (const n of hitLines) results[i].hits.push(`${file}:${n + 1}: ${lines[n].trim().slice(0, 140)}`)
    }
  }
  return results.map(({ leftover, hits, usedAllow }) => ({
    leftover,
    hits,
    unusedAllow: leftover.allow.filter((entry) => !usedAllow.has(entry.file)),
    ok: hits.length === 0
  }))
}

function printRules(results, verbose) {
  const width = Math.max(...results.map((r) => r.rule.id.length))
  for (const { rule, found, sites, missing, ok } of results) {
    console.log(
      `${rule.id.padEnd(width)}  expected ${describe(rule.expect).padStart(5)}  found ${String(found).padStart(4)}  ${ok ? 'ok' : 'FAIL'}`
    )
    for (const file of missing) console.log(`    missing file: ${file}`)
    if (!ok) console.log(`    fix: ${rule.onConflict}`)
    if (verbose || !ok) for (const site of sites) console.log(`    ${site}`)
  }
}

function printFiles(results, sourceProblems) {
  const width = Math.max(...results.map((r) => r.entry.target.length))
  for (const { entry, found, ok } of results) {
    const state = ok ? 'ok' : found === null ? 'FAIL (missing)' : 'FAIL (upstream changed it)'
    console.log(`file ${entry.target.padEnd(width)}  ${state}`)
  }
  if (results.some((r) => !r.ok)) {
    console.log('    fix: look at the new upstream file, then set its upstreamSha256 in passero/rebrand/rules.mjs ICON_FILES')
  }
  for (const problem of sourceProblems) console.log(`icons: FAIL ${problem}`)
}

function printLeftovers(results) {
  for (const { leftover, hits, unusedAllow, ok } of results) {
    console.log(`leftover ${leftover.id}: ${ok ? 'ok' : `FAIL (${hits.length})`}`)
    for (const hit of hits) console.log(`    ${hit}`)
    for (const entry of unusedAllow) console.log(`    note: allowlist entry matches nothing now: ${entry.file}`)
  }
}

function printHomeNames({ unexplained, unused }) {
  console.log(`leftover home-names: ${unexplained.length === 0 ? 'ok' : `FAIL (${unexplained.length})`}`)
  for (const hit of unexplained) console.log(`    ${hit.file}:${hit.line}: ${hit.token} (${hit.kind}) ${hit.text}`)
  if (unexplained.length > 0) {
    console.log('    fix: rename it with a rule in passero/rebrand/rules.mjs, or add it to HOME_NAME_ALLOW with the reason it never reaches the home')
  }
  for (const { name, group } of unused) console.log(`    note: HOME_NAME_ALLOW ${group.id} entry ${name} matches nothing now`)
}

function printRetiredNames(hits) {
  console.log(`leftover retired-home-names: ${hits.length === 0 ? 'ok' : `FAIL (${hits.length})`}`)
  for (const hit of hits) console.log(`    ${hit.file}:${hit.line}: ${hit.token} ${hit.text}`)
  if (hits.length > 0) console.log('    fix: add this file to the rule that renames the name, so its reader and writer use the same passero name')
}

function main(argv) {
  const command = argv[0]
  const rootFlag = argv.indexOf('--root')
  const root = resolve(
    rootFlag === -1 ? join(dirname(fileURLToPath(import.meta.url)), '..', '..') : argv[rootFlag + 1]
  )
  const verbose = argv.includes('--verbose')
  const onlyFlag = argv.indexOf('--only')
  const only = onlyFlag === -1 ? null : argv[onlyFlag + 1].split(',')
  const unknown = only?.filter((id) => !RULES.some((rule) => rule.id === id)) ?? []
  if (unknown.length > 0) {
    console.error(`unknown rule id: ${unknown.join(', ')}`)
    return 2
  }

  if (command === 'check' || command === 'apply') {
    const rules = only ? RULES.filter((rule) => only.includes(rule.id)) : RULES
    const { results, rewritten } = runRules(root, rules)
    printRules(results, verbose)
    const files = only ? [] : runFiles(root)
    const sourceProblems = only ? [] : iconSourceProblems(root)
    if (!only) printFiles(files, sourceProblems)
    if (results.some((r) => !r.ok) || files.some((r) => !r.ok) || sourceProblems.length > 0) {
      if (command === 'apply') console.log('apply: nothing written, fix the failures first')
      return 1
    }
    if (command === 'check') return 0
    for (const [file, text] of rewritten) writeFileSync(join(root, file), text)
    writeIconFiles(root, files.map((result) => result.entry))
    console.log(`apply: wrote ${rewritten.size} files and ${files.length} icon files`)
  } else if (command !== 'leftovers') {
    console.error('usage: rebrand.mjs check|apply|leftovers [--root <dir>] [--only <ids>] [--verbose]')
    return 2
  }
  const leftovers = findLeftovers(root)
  printLeftovers(leftovers)
  const homeNames = checkHomeNames(root, HOME_NAME_ALLOW)
  printHomeNames(homeNames)
  const retired = findRetiredNames(root, RETIRED_HOME_NAMES)
  printRetiredNames(retired)
  return leftovers.every((r) => r.ok) && homeNames.unexplained.length === 0 && retired.length === 0 ? 0 : 1
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2))
}
