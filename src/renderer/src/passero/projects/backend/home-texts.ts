// The files Passero writes into the Home repo: shared rules, the Router's and each Lead's role, and the pointers
// every agent follows to the other repos. Agents of any vendor read them (Codex and Antigravity read AGENTS.md
// from the repo root down; Claude Code reads CLAUDE.md, which points at AGENTS.md).
import type { LaunchConfig } from '../model'

export type RepoPointer = { name: string; path: string; repoId: string | null }

export const OTHER_REPOS = '其他仓库'
export const ROUTER_ROLE = 'Router 的角色'
export const LEAD_ROLE = 'Lead 的角色'
export const GOAL = '目标'
export const INSTRUCTIONS = '说明'
export const REPOS = '仓库'

export const CLAUDE_POINTER = '@AGENTS.md\n'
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

/** The body of `## heading`, up to the next `#`/`##` heading; null when the file has no such section. */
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

/** Puts `## heading` with this body in place of the old one, or at the end; every other line stays as it was. */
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

/** Adds the section only when the file has none, so the user's own wording is never replaced. */
export function addSectionIfAbsent(text: string, heading: string, body: string): string {
  return sectionAt(text, heading) ? text : upsertSection(text, heading, body)
}

export function repoPointerLines(repos: RepoPointer[]): string {
  return repos
    .map((r) => `- ${r.name}：${r.path}${r.repoId ? `（Orca 里的仓库 id：${r.repoId}）` : ''}`)
    .join('\n')
}

export function homeAgentsFile(repos: RepoPointer[]): string {
  return [
    '# Home',
    '',
    '这是 Home 仓库：放共用的规则、技能和文档。Router 从 router/ 启动，每个 Project 的 Lead 从 projects/<名字>/ 启动；代码留在各自的仓库里。',
    '',
    `## ${OTHER_REPOS}`,
    '',
    repoPointerLines(repos) || '（还没有）',
    ''
  ].join('\n')
}

function launchFlags(worker: LaunchConfig): string {
  const model = worker.model ? ` --model ${worker.model}` : ''
  const effort = worker.model && worker.effort ? ` --effort ${worker.effort}` : ''
  return `--agent ${worker.agent}${model}${effort}`
}

// Workers start in the repos, so they never read these files: the ask format travels inside every spec.
export const WORKER_NOTE = [
  '要我拿主意时，运行 orca orchestration ask，然后结束这一轮，答案会作为消息叫醒你。',
  '--question 第一行写问题，第二行起每个选项占一行，写成：名字 | 说明 | +好处 | -代价',
  '推荐的那个在名字后加 (推荐)。--options 只写各个选项的名字，用英文逗号隔开。'
].join('\n')

const ASK_FORMAT = [
  '要用户在几个做法里选一个时，每个选项占一行，写成：名字 | 说明 | +好处 | -代价；推荐的那个在名字后加 (推荐)。'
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
    `   orca orchestration worker-start --spec "<要做什么，做到什么样算完>" --task-title "<短标题>" ${launchFlags(worker)} --worktree new-top-level --repo id:<仓库 id>`,
    '   --spec 的末尾原样附上下面“给 Worker 的话”。开完就结束这一轮，Worker 报告、提问或停下时 Orca 会叫醒你。',
    '5. Worker 提问时，凭已有的决定就能答的，用 orca orchestration reply --id <消息 id> --body "<答案>" 答；要用户拿主意的就不答，结束这一轮。Passero 把问题做成卡片给用户，答案直接回给 Worker，你这里会收到一行“用户替你回答了……”，知道就行，不用回。',
    '6. 同一类事反复出现时，问用户要不要开成一个 Project。',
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
    `1. 开工前读本文件的“${GOAL}”“${INSTRUCTIONS}”“${REPOS}”三节。${MEMORY_RULE}产出的文件放 files/。`,
    '2. 能当场答的问题，自己读文件、自己答。',
    `3. 要改代码或要跑一阵子的活交给 Worker，仓库从“${REPOS}”一节里挑：`,
    `   orca orchestration worker-start --spec "<要做什么，做到什么样算完>" --task-title "<短标题>" ${launchFlags(worker)} --worktree new-top-level --repo id:<仓库 id>`,
    '   --spec 的末尾原样附上下面“给 Worker 的话”。开完就结束这一轮，Worker 报告、提问或停下时 Orca 会叫醒你。',
    '4. Worker 提问时，凭本文件和记忆就能答的，用 orca orchestration reply --id <消息 id> --body "<答案>" 答；要用户拿主意的就不答，结束这一轮。Passero 把问题做成卡片给用户，答案直接回给 Worker，你这里会收到一行“用户替你回答了……”，知道就行，不用回。',
    '5. Worker 做完时，用两三句话告诉用户做了什么、结果在哪、等用户验收什么。',
    `6. ${ASK_FORMAT}`,
    '',
    '给 Worker 的话：',
    '',
    WORKER_NOTE
  ].join('\n')
}

export function routerAgentsFile(worker: LaunchConfig): string {
  return upsertSection('# Router\n', ROUTER_ROLE, routerRole(worker))
}

export type ProjectText = { name: string; goal: string; instructions: string; repos: RepoPointer[] }

export function projectAgentsFile(p: ProjectText, worker: LaunchConfig): string {
  let text = `# ${p.name}\n`
  text = upsertSection(text, GOAL, p.goal || '（待定）')
  text = upsertSection(text, INSTRUCTIONS, p.instructions || '（暂无）')
  text = upsertSection(text, REPOS, repoPointerLines(p.repos) || '（暂无）')
  return upsertSection(text, LEAD_ROLE, leadRole(p.name, worker))
}

/** Repo names from a `仓库` section: the text before the first `：` of each `- ` line. */
export function repoNamesIn(section: string | null): string[] {
  return (section ?? '')
    .split('\n')
    .map((l) => /^\s*-\s*([^：:]+)[：:]/.exec(l)?.[1]?.trim())
    .filter((n): n is string => Boolean(n))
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
