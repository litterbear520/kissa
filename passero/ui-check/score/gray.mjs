// Check 2: gray explanatory text. Judges the raw text scan from the audit driver (and the prototype, as reference).
import fs from 'node:fs'
import path from 'node:path'
import { table } from './table.mjs'
import { GRAY_TEXT_MAX } from './thresholds.mjs'

const CATALOGS = ['zh', 'en']

/** gray: low saturation, below 7:1 against its background, and not the theme's body text color. */
export const isGray = (t) => t.saturation < 0.15 && t.contrast < 7 && !t.primary
/** sentence-like: CJK punctuation with text after it or 。？！ at the end, ASCII punctuation then a space and text,
 * at least 10 CJK characters, or at least 6 words. */
export function isSentence(s) {
  const cjk = (s.match(/[㐀-鿿]/g) ?? []).length
  const words = s.split(/\s+/).filter((w) => /[A-Za-z]/.test(w)).length
  return (
    /[。，；：？！]\S/.test(s) ||
    /[。？！]$/.test(s) ||
    /[.,;:?!]\s+\S/.test(s) ||
    cjk >= 10 ||
    words >= 6
  )
}
/** Empty states are excluded: an i18n key with a segment that starts with "empty", or upstream's cmdk empty slot. */
const emptyKey = (key) => key.split('.').some((seg) => seg.startsWith('empty'))

function flatten(obj, prefix, out) {
  for (const [k, v] of Object.entries(obj)) {
    if (v && typeof v === 'object') {
      flatten(v, `${prefix}${k}.`, out)
    } else if (typeof v === 'string') {
      out.push([`${prefix}${k}`, v])
    }
  }
  return out
}

export function loadCatalog(repo) {
  const exact = new Map()
  const patterns = []
  for (const lang of CATALOGS) {
    const file = path.join(repo, 'src/renderer/src/i18n/locales', `${lang}.json`)
    for (const [key, raw] of flatten(JSON.parse(fs.readFileSync(file, 'utf8')), '', [])) {
      const value = raw
        .replace(/<\/?\d+>/g, '')
        .replace(/\s+/g, ' ')
        .trim()
      const literal = value.replace(/\{\{[^}]*\}\}/g, '')
      // A value that is mostly placeholders ("{{a}} · {{b}}") would match any data; it needs two letters of its own.
      if ((literal.match(/[\p{L}\p{N}]/gu) ?? []).length < 2) {
        continue
      }
      if (literal === value) {
        if (!exact.has(value)) {
          exact.set(value, key)
        }
      } else {
        const source = value
          .split(/\{\{[^}]*\}\}/)
          .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
          .join('.+?')
        patterns.push([new RegExp(`^${source}$`, 's'), key])
      }
    }
  }
  return (text) => {
    if (exact.has(text)) {
      return exact.get(text)
    }
    return patterns.find(([re]) => re.test(text))?.[1] ?? null
  }
}

const short = (s) => (s.length > 50 ? `${s.slice(0, 49)}…` : s)

export function scoreGray(audit, protoScan, repo) {
  const lookup = loadCatalog(repo)
  const out = []
  const hits = [['screen', 'text', 'color', 'bg', 'contrast', 'i18n key']]
  const excluded = [['screen', 'text', 'i18n key', 'reason']]
  const perScreen = [['screen', 'texts scanned', 'gray+sentence', 'counted', 'excluded']]
  let total = 0
  for (const s of audit.screens) {
    if (s.missing || s.crashed) {
      perScreen.push([s.name, '-', '-', s.crashed ? 'audit run crashed' : 'missing in app', '-'])
      continue
    }
    let candidates = 0
    let counted = 0
    let skipped = 0
    for (const t of s.text) {
      if (!isGray(t) || !isSentence(t.text)) {
        continue
      }
      candidates++
      const key = lookup(t.text) ?? (t.full !== t.text ? lookup(t.full) : null)
      if (!key) {
        continue
      }
      if (t.emptyMark || emptyKey(key)) {
        skipped++
        excluded.push([
          s.name,
          short(t.text),
          key,
          t.emptyMark ? 'excluded: empty state (cmdk empty slot)' : 'excluded: empty state (key)'
        ])
        continue
      }
      counted++
      hits.push([s.name, short(t.text), t.color, t.bg, t.contrast.toFixed(2), key])
    }
    total += counted
    perScreen.push([
      s.name + (s.audit ? ' (audit-only)' : ''),
      s.text.length,
      candidates,
      counted,
      skipped
    ])
  }
  out.push('Counted hits (gray, sentence-like, from the i18n catalog)')
  out.push(hits.length > 1 ? table(hits) : '(none)')
  out.push('')
  out.push('Excluded hits')
  out.push(excluded.length > 1 ? table(excluded) : '(none)')
  out.push('')
  out.push('Per screen')
  out.push(table(perScreen))
  if (protoScan) {
    const ref = [['prototype screen', 'texts scanned', 'gray+sentence']]
    let refTotal = 0
    for (const [name, texts] of Object.entries(protoScan).sort()) {
      const n = texts.filter((t) => isGray(t) && isSentence(t.text)).length
      refTotal += n
      ref.push([name, texts.length, n])
    }
    ref.push(['total', '', refTotal])
    out.push('')
    out.push('Reference only: the prototype (no i18n catalog, so gray + sentence-like alone)')
    out.push(table(ref))
  }
  const missing = audit.screens.filter((s) => s.missing || s.crashed).length
  const pass = total <= GRAY_TEXT_MAX && missing === 0
  out.push(
    `CHECK 2 gray-explanatory-text: ${pass ? 'PASS' : 'FAIL'} ` +
      `(${total} counted, target ${GRAY_TEXT_MAX}; ${missing} screens missing in app or crashed)`
  )
  return { text: out.join('\n'), pass }
}
