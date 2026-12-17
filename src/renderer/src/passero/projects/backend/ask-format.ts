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

/** A question the Router wrote to a file: an optional `# title`, then the question, its context and
 *  at least two option lines. Anything less is still being written, or broken, and is not a card yet. */
export function parseAskFile(text: string): { title: string; ask: Ask } | null {
  const lines = text.split('\n')
  const first = lines.findIndex((l) => l.trim())
  const heading = first === -1 ? null : /^#\s+(.+)$/.exec(lines[first]!.trim())
  const ask = parseAsk(heading ? lines.slice(first + 1).join('\n') : text, [])
  if (!ask.question || ask.question.includes('|') || ask.options.length < 2) {
    return null
  }
  return { title: heading?.[1]?.trim() || ask.question, ask }
}
