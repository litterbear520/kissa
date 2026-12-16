// Claude Code (2.1.277 and later), Codex and Antigravity read every AGENTS.md from where they start up to the repo root.
import type { LaunchConfig } from '../model'

/** A repo as AGENTS.md points at it: its name, what it is (its own description, when it has one),
 *  where it is here and where to clone it from. Orca's repo ids differ per machine, so no file names one. */
export type RepoPointer = { name: string; what: string | null; path: string; remote: string | null }

/** A part of AGENTS.md that Passero writes: under its heading and between paired markers, so the
 *  user's own text around it, and Markdown headings inside it, stay as written. */
export type Field = { heading: string; key: string }

export const OTHER_REPOS: Field = { heading: '其他仓库', key: 'other-repos' }
export const ROUTER_ROLE: Field = { heading: 'Router 的角色', key: 'router-role' }
export const LEAD_ROLE: Field = { heading: 'Lead 的角色', key: 'lead-role' }
export const GOAL: Field = { heading: '目标', key: 'goal' }
export const INSTRUCTIONS: Field = { heading: '说明', key: 'instructions' }
export const REPOS: Field = { heading: '仓库', key: 'repos' }

/** What an older Passero wrote into CLAUDE.md; that file now keeps Claude from reading AGENTS.md itself. */
export function isClaudePointer(text: string): boolean {
  return text.trim() === '@AGENTS.md'
}
export const MEMORY_START = '# 记忆\n\n'

function sectionAt(text: string, heading: string): { start: number; end: number } | null {
  const lines = text.split('\n')
  const start = lines.findIndex((l) => l.trim() === `## ${heading}`)
  if (start === -1) {
    return null
  }
  const next = lines.findIndex((l, i) => i > start && /^#{1,2} /.test(l))
  return { start, end: next === -1 ? lines.length : next }
}

/** A heading's text up to the next heading: how files written before the markers are read. */
export function readSection(text: string, heading: string): string | null {
  const at = sectionAt(text, heading)
  return at
    ? text
        .split('\n')
        .slice(at.start + 1, at.end)
        .join('\n')
        .trim()
    : null
}

export function upsertSection(text: string, heading: string, body: string): string {
  const block = [`## ${heading}`, '', body.trim(), '']
  const lines = text.split('\n')
  const at = sectionAt(text, heading)
  if (at) {
    return [...lines.slice(0, at.start), ...block, ...lines.slice(at.end)].join('\n')
  }
  const head = text.trimEnd()
  return `${head ? `${head}\n\n` : ''}${block.join('\n')}`
}

const openMark = (f: Field): string => `<!-- passero:${f.key} -->`
const closeMark = (f: Field): string => `<!-- /passero:${f.key} -->`

function markedAt(text: string, f: Field): { start: number; end: number; body: string } | null {
  const start = text.indexOf(openMark(f))
  const close = start === -1 ? -1 : text.indexOf(closeMark(f), start)
  return close === -1
    ? null
    : {
        start,
        end: close + closeMark(f).length,
        body: text.slice(start + openMark(f).length, close)
      }
}

export function readField(text: string, f: Field): string | null {
  const marked = markedAt(text, f)
  return marked ? marked.body.trim() : readSection(text, f.heading)
}

/** Replaces only this field; one from before the markers takes its heading's old text with it. */
export function writeField(text: string, f: Field, body: string): string {
  const block = `${openMark(f)}\n${body.trim()}\n${closeMark(f)}`
  const marked = markedAt(text, f)
  return marked
    ? `${text.slice(0, marked.start)}${block}${text.slice(marked.end)}`
    : upsertSection(text, f.heading, block)
}

export function addFieldIfAbsent(text: string, f: Field, body: string): string {
  return readField(text, f) === null ? writeField(text, f, body) : text
}

export function repoPointerLine(r: RepoPointer): string {
  const clone = r.remote ? `本地没有的话，从 ${r.remote} 克隆。` : ''
  return `- ${r.name}${r.what ? `（${r.what}）` : ''}：${r.path}。${clone}`
}

const SKIPPED = /^(#|!\[|\[!|<|```|>|\||---|===|\[!\[)/

/** A README's first sentence, as plain text: what the repo says it is. */
export function firstSentence(readme: string): string | null {
  const lines = readme.split('\n').map((l) => l.trim())
  const start = lines.findIndex((l) => l && !SKIPPED.test(l))
  if (start === -1) {
    return null
  }
  const end = lines.findIndex((l, i) => i > start && (!l || SKIPPED.test(l)))
  const text = lines
    .slice(start, end === -1 ? undefined : end)
    .join(' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`]/g, '')
  const sentence = /^(.+?)(?:[。！？]|[.!?](?:\s|$))/.exec(text)?.[1] ?? text
  return (
    sentence
      .replace(/[（(）)]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || null
  )
}

export function repoPointerLines(repos: RepoPointer[]): string {
  return repos.map(repoPointerLine).join('\n')
}

const POINTER = /^\s*-\s*([^（(：:]+?)\s*(?:[（(]([^）)]*)[）)])?\s*[：:]\s*(.*?)\s*(?:。|$)/

/** A pointer line read back; a line from an older Passero has no "what" and may end in its id. */
export function parsePointer(
  line: string
): { name: string; what: string | null; path: string } | null {
  const m = POINTER.exec(line)
  if (!m?.[1]) {
    return null
  }
  const path = (m[3] ?? '').replace(OLD_ID, '').trim()
  return { name: m[1].trim(), what: m[2]?.trim() || null, path }
}

// What an older Passero wrote after the path; Orca's ids differ per machine.
const OLD_ID = /[（(]Orca 里的仓库 id[：:][^）)]*[）)]\s*$/

/** A pointer section in today's form: no repo ids, a clone source for the repos here. */
export function withoutRepoIds(section: string, known: readonly RepoPointer[]): string {
  return section
    .split('\n')
    .map((line) => {
      const p = OLD_ID.test(line) ? parsePointer(line) : null
      if (!p) {
        return line
      }
      const here = known.find((r) => r.path === p.path)
      return repoPointerLine(here ?? { name: p.name, what: p.what, path: p.path, remote: null })
    })
    .join('\n')
}

export function homeAgentsFile(repos: RepoPointer[]): string {
  const intro = [
    '# Home',
    '',
    '这是 Home 仓库：放共用的规则、技能和文档。Router 从 router/ 启动，每个 Project 的 Lead 从 projects/<名字>/ 启动；代码留在各自的仓库里。',
    ''
  ].join('\n')
  return writeField(intro, OTHER_REPOS, repoPointerLines(repos) || '（还没有）')
}

function launchFlags(worker: LaunchConfig): string {
  const model = worker.model ? ` --model ${worker.model}` : ''
  const effort = worker.model && worker.effort ? ` --effort ${worker.effort}` : ''
  return `--agent ${worker.agent}${model}${effort}`
}

export const WORKER_NOTE = [
  '要我拿主意时，运行 orca orchestration ask，然后结束这一轮，答案会作为消息叫醒你。',
  '--question 第一行写问题，第二行起每个选项占一行，写成：名字 | 说明 | +好处 | -代价',
  '推荐的那个在名字后加 (推荐)。--options 只写各个选项的名字，用英文逗号隔开。'
].join('\n')

const ASK_FORMAT = [
  '要用户在几个做法里选一个时，每个选项占一行，写成：名字 | 说明 | +好处 | -代价；推荐的那个在名字后加 (推荐)。'
].join('\n')

/** The subject of the coordinator's mail that keeps a Worker's question open while the user decides; Orca
 *  otherwise tells the Worker to decide alone once its coordinator stops without answering. */
export const ASKING_USER = 'Asking the user'

const USER_DECIDES = [
  '要用户拿主意的不答，先让 Worker 等着，再结束这一轮：',
  `   orca orchestration send --to dispatch:<问题里的 dispatchId> --thread-id <消息 id> --subject "${ASKING_USER}" --body "<问了用户什么>"`,
  '   Passero 把问题做成卡片给用户，答案直接回给 Worker，你这里会收到一行“用户替你回答了……”，知道就行，不用回。'
].join('\n')

const MEMORY_RULE =
  '用户定下的事、以后还用得上的事实，一条一行写进 memory/MEMORY.md；动手前先读它。'

export function routerRole(worker: LaunchConfig): string {
  return [
    '你是 Router：用户的事先到你这里。你决定自己答、交给一个 Project，还是开一个 Worker。',
    '',
    `1. ${MEMORY_RULE}`,
    '2. 能当场答的问题，自己读文件、自己答。',
    '3. 属于某个 Project 的事交给它的 Lead。Project 都在 ../projects/ 下，读它的 AGENTS.md 确认归属；Lead 的地址在 ../.passero/state.json 的 projects.<名字>.address。运行：',
    '   orca orchestration send --to <地址> --subject "<一句话>" --body "<要做什么，做到什么样算完>"',
    '   然后告诉用户交给了哪个 Project。地址为空说明那个 Lead 没在运行，告诉用户去打开它。',
    '4. 不属于任何 Project、又要动手的活，开一个 Worker，仓库从 ../AGENTS.md 的“其他仓库”里挑：',
    `   orca orchestration worker-start --spec "<要做什么，做到什么样算完>" --task-title "<短标题>" ${launchFlags(worker)} --worktree new-top-level --repo path:<本地路径>`,
    '   --spec 的末尾原样附上下面“给 Worker 的话”。开完就结束这一轮，Worker 报告、提问或停下时 Orca 会叫醒你。',
    `5. Worker 提问时，凭已有的决定就能答的，用 orca orchestration reply --id <消息 id> --body "<答案>" 答；${USER_DECIDES}`,
    '6. 同一类事反复出现时，问用户要不要开成一个 Project。用户同意或要开一个时，写 ../projects/<名字>/AGENTS.md：',
    `   第一行 # <名字>，再写“## ${GOAL.heading}”（要做成什么）和“## ${REPOS.heading}”（照 ../AGENTS.md“${OTHER_REPOS.heading}”的写法，一个仓库一行）两节。`,
    '   Passero 一分钟内给它开好 Lead：隔几秒读一次 ../.passero/state.json，projects.<名字>.address 有值了，再照第 3 条把活交给它。',
    `7. ${ASK_FORMAT}`,
    '',
    '给 Worker 的话：',
    '',
    WORKER_NOTE
  ].join('\n')
}

export function leadRole(name: string, worker: LaunchConfig): string {
  return [
    `你是 Project「${name}」的 Lead。用户和 Router 找你说这个 Project 的事；活交给 Worker 去做，你盯着它们，把结果和要用户拿主意的事讲给用户。`,
    '',
    `1. 开工前读本文件的“${GOAL.heading}”“${INSTRUCTIONS.heading}”“${REPOS.heading}”三节。${MEMORY_RULE}产出的文件放 files/。`,
    '2. 能当场答的问题，自己读文件、自己答。',
    `3. 要改代码或要跑一阵子的活交给 Worker，仓库从“${REPOS.heading}”一节里挑：`,
    `   orca orchestration worker-start --spec "<要做什么，做到什么样算完>" --task-title "<短标题>" ${launchFlags(worker)} --worktree new-top-level --repo path:<本地路径>`,
    '   --spec 的末尾原样附上下面“给 Worker 的话”。开完就结束这一轮，Worker 报告、提问或停下时 Orca 会叫醒你。',
    `4. Worker 提问时，凭本文件和记忆就能答的，用 orca orchestration reply --id <消息 id> --body "<答案>" 答；${USER_DECIDES}`,
    '5. Worker 做完时，用两三句话告诉用户做了什么、结果在哪、等用户验收什么。',
    `6. ${ASK_FORMAT}`,
    '',
    '给 Worker 的话：',
    '',
    WORKER_NOTE
  ].join('\n')
}

export function routerAgentsFile(worker: LaunchConfig): string {
  return writeField('# Router\n', ROUTER_ROLE, routerRole(worker))
}

export type ProjectText = { name: string; goal: string; instructions: string; repos: RepoPointer[] }

export function projectAgentsFile(p: ProjectText, worker: LaunchConfig): string {
  const edits: ProjectEdit[] = [
    { field: 'goal', text: p.goal },
    { field: 'instructions', text: p.instructions },
    { field: 'repos', text: repoPointerLines(p.repos) },
    { field: 'role', name: p.name, worker }
  ]
  return edits.reduce(editProjectAgents, `# ${p.name.replace(/\s+/g, ' ').trim()}\n`)
}

/** One setting written back to a Project's AGENTS.md. */
export type ProjectEdit =
  | { field: 'name'; name: string }
  | { field: 'goal' | 'instructions' | 'repos'; text: string }
  /** The Lead's role names the Project and the Worker launch. */
  | { field: 'role'; name: string; worker: LaunchConfig }

const EMPTY: Record<'goal' | 'instructions' | 'repos', string> = {
  goal: '（待定）',
  instructions: '（暂无）',
  repos: '（暂无）'
}
const FIELDS = { goal: GOAL, instructions: INSTRUCTIONS, repos: REPOS }

/** Writes one setting; every other line of the file stays as it is on disk. */
export function editProjectAgents(text: string, edit: ProjectEdit): string {
  switch (edit.field) {
    case 'name':
      return withTitle(text, edit.name)
    case 'role':
      return writeField(text, LEAD_ROLE, leadRole(edit.name, edit.worker))
    case 'goal':
    case 'instructions':
    case 'repos':
      return writeField(text, FIELDS[edit.field], edit.text.trim() || EMPTY[edit.field])
  }
}

/** The repos a 仓库 section points at, each by the name Orca shows for it when it is here. */
export function repoNamesIn(
  section: string | null,
  known: readonly Pick<RepoPointer, 'name' | 'path'>[] = []
): string[] {
  return (section ?? '').split('\n').flatMap((line) => {
    const p = parsePointer(line)
    return p ? [known.find((r) => r.path === p.path)?.name ?? p.name] : []
  })
}

/** The 仓库 section for `names`: a repo here at its current place, else the line it already had. */
export function repoSection(names: string[], current: string | null, known: RepoPointer[]): string {
  const lines = (current ?? '').split('\n')
  const body = names
    .map((name) => {
      const pointer = known.find((r) => r.name === name)
      if (pointer) {
        return repoPointerLine(pointer)
      }
      return (
        lines.find((l) => parsePointer(l)?.name === name) ?? `- ${name}：（这台机器上没找到）。`
      )
    })
    .join('\n')
  return body || '（暂无）'
}

export const PLACEHOLDERS = new Set(['（待定）', '（暂无）', '（还没有）'])

/** The file's first `# ` heading: a Project's name, which can differ from its folder. */
export function readTitle(text: string): string | null {
  return /^# (.+)$/m.exec(text)?.[1]?.trim() || null
}

export function withTitle(text: string, title: string): string {
  const line = `# ${title.replace(/\s+/g, ' ').trim()}`
  const lines = text.split('\n')
  const at = lines.findIndex((l) => l.startsWith('# '))
  if (at === -1) {
    return `${line}\n\n${text}`
  }
  lines[at] = line
  return lines.join('\n')
}

const MEMORY_LINE = /^\s*[-*]\s+(.+)$/

export function memoryItems(text: string): string[] {
  return text
    .split('\n')
    .map((l) => MEMORY_LINE.exec(l)?.[1]?.trim())
    .filter((l): l is string => Boolean(l))
}

/** Takes out the lines of `removed` and adds `added` at the end; everything else in the file stays as written. */
export function editMemory(text: string, removed: string[], added: string[]): string {
  const lines = text.split('\n')
  for (const item of removed) {
    const at = lines.findIndex((l) => MEMORY_LINE.exec(l)?.[1]?.trim() === item)
    if (at !== -1) {
      lines.splice(at, 1)
    }
  }
  const body = lines.join('\n').trimEnd()
  if (added.length === 0) {
    return removed.length === 0 ? text : `${body}\n`
  }
  const gap = MEMORY_LINE.test(body.split('\n').at(-1) ?? '') ? '\n' : '\n\n'
  const more = added.map((a) => `- ${a.replace(/\s+/g, ' ').trim()}`).join('\n')
  return `${body ? `${body}${gap}` : ''}${more}\n`
}

export function routerFirstPrompt(): string {
  return '你是 Router。先读 AGENTS.md 和 memory/MEMORY.md，再用一两句话向用户打个招呼，说你能做什么。'
}

export function leadFirstPrompt(name: string): string {
  return `你是 Project「${name}」的 Lead。先读 AGENTS.md 和 memory/MEMORY.md，再用一两句话向用户打个招呼：说这个 Project 要做什么，问用户先从哪件事开始。`
}

export function leadResumePrompt(name: string): string {
  return `Project「${name}」重新打开了。先读 AGENTS.md 和 memory/MEMORY.md，再用一两句话告诉用户你接着做什么。`
}
