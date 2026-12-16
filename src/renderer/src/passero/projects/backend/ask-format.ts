// Workers write each option of a question on its own line as "name | detail | +pro | -con", the recommended one marked "(推荐)".
import type { Ask, AskOption } from '../model'

const RECOMMENDED = /\s*[（(]\s*(推荐|recommended)\s*[)）]\s*/i
const LIST_MARK = /^\s*(?:[-*•]|\d+[.)、])\s+/

function optionOf(line: string): { option: AskOption; recommended: boolean } | null {
  const parts = line
    .replace(LIST_MARK, '')
    .split('|')
    .map((p) => p.trim())
  const label = parts[0]?.replace(RECOMMENDED, ' ').trim()
  if (!label) {
    return null
  }
  const option: AskOption = { label, pros: [], cons: [], warnings: [] }
  const details: string[] = []
  for (const part of parts.slice(1).filter(Boolean)) {
    const body = part.slice(1).trim()
    if (part.startsWith('+')) {
      option.pros.push(body)
    } else if (part.startsWith('-')) {
      option.cons.push(body)
    } else if (part.startsWith('!')) {
      option.warnings.push(body)
    } else {
      details.push(part)
    }
  }
  if (details.length) {
    option.detail = details.join('；')
  }
  return { option, recommended: RECOMMENDED.test(parts[0] ?? '') }
}

function cardOf(question: string, context: string[], lines: string[]): Ask {
  const parsed = lines.map(optionOf).filter((o) => o !== null)
  const recommended = parsed.findIndex((o) => o.recommended)
  return {
    question,
    ...(context.length ? { context: context.join('\n') } : {}),
    options: parsed.map((o) => o.option),
    recommended: recommended === -1 ? null : recommended,
    picked: null
  }
}

export function parseAsk(text: string, plainOptions: readonly string[]): Ask {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  const optionLines = lines.filter((l) => l.includes('|'))
  const prose = lines.filter((l) => !l.includes('|'))
  const question = prose[0] ?? text.trim()
  if (optionLines.length >= 2) {
    return cardOf(question, prose.slice(1), optionLines)
  }
  return cardOf(question, prose.slice(1), [...plainOptions])
}

export const SKIPPED_ANSWER = '用户跳过了这个问题：按你自己的判断继续，或换个问法再问。'

export function answerText(ask: Ask): string | null {
  if (ask.picked === 'own') {
    return ask.ownAnswer?.trim() || SKIPPED_ANSWER
  }
  return ask.picked === null ? null : (ask.options[ask.picked]?.label ?? null)
}
