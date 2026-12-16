import { describe, expect, it } from 'vitest'
import {
  GOAL,
  INSTRUCTIONS,
  LEAD_ROLE,
  OTHER_REPOS,
  REPOS,
  addFieldIfAbsent,
  editMemory,
  editProjectAgents,
  firstSentence,
  memoryItems,
  projectAgentsFile,
  readField,
  readTitle,
  repoNamesIn,
  repoPointerLine,
  repoSection,
  withoutRepoIds
} from './home-texts'

const worker = { agent: 'codex', model: 'gpt-5', effort: 'high', surface: 'terminal' as const }

const created = projectAgentsFile(
  { name: '语音评估', goal: '旧目标', instructions: '', repos: [] },
  worker
)

describe('the fields Passero writes into AGENTS.md', () => {
  it('reads back what it wrote, Markdown headings and code blocks included', () => {
    const body = 'A\n## B\n```\n## C\n```\nD'
    const next = editProjectAgents(created, { field: 'instructions', text: body })
    expect(readField(next, INSTRUCTIONS)).toBe(body)
    expect(readField(next, GOAL)).toBe('旧目标')
    const again = editProjectAgents(next, { field: 'instructions', text: body })
    expect(again).toBe(next)
  })

  it('writes one field into the file as it is now, so text written elsewhere stays', () => {
    const elsewhere = editProjectAgents(created, { field: 'goal', text: '外面改的目标' })
    const withNote = `${elsewhere}\n## 我的笔记\n\n别动我\n`
    const renamed = editProjectAgents(withNote, { field: 'name', name: '语音评估 v2' })
    expect(readTitle(renamed)).toBe('语音评估 v2')
    expect(readField(renamed, GOAL)).toBe('外面改的目标')
    expect(renamed).toContain('## 我的笔记\n\n别动我\n')
    const role = editProjectAgents(renamed, { field: 'role', name: '语音评估 v2', worker })
    expect(readField(role, LEAD_ROLE)).toContain('Project「语音评估 v2」')
    expect(readField(role, LEAD_ROLE)).toContain('--agent codex --model gpt-5 --effort high')
    expect(readField(role, GOAL)).toBe('外面改的目标')
  })

  it('takes over a section written before the markers, keeping the sections after it', () => {
    const old = '# P\n\n## 目标\n\n旧\n\n## Notes\n\nmine\n'
    const next = editProjectAgents(old, { field: 'goal', text: '新\n## 小标题\n正文' })
    expect(readField(next, GOAL)).toBe('新\n## 小标题\n正文')
    expect(next).toContain('## Notes\n\nmine\n')
    expect(readField(old, GOAL)).toBe('旧')
  })

  it('adds a field only where the file has none', () => {
    const home = '# Home\n\n## 其他仓库\n\n- mine：/x。\n'
    expect(addFieldIfAbsent(home, OTHER_REPOS, '- new：/y。')).toBe(home)
    expect(readField(addFieldIfAbsent('# Home\n', OTHER_REPOS, '- new：/y。'), OTHER_REPOS)).toBe(
      '- new：/y。'
    )
  })
})

describe('repo pointers', () => {
  const app = { name: 'app', what: '语音链路', path: '/r/app', remote: 'git@x:me/app.git' }

  it('point by path and clone source, never by an Orca repo id', () => {
    expect(repoPointerLine(app)).toBe(
      '- app（语音链路）：/r/app。本地没有的话，从 git@x:me/app.git 克隆。'
    )
    expect(repoPointerLine({ ...app, what: null, remote: null })).toBe('- app：/r/app。')
  })

  it('read back by the name Orca shows for the repo at that path', () => {
    const section = [repoPointerLine(app), '- gone：/far。'].join('\n')
    expect(repoNamesIn(section, [{ name: 'app here', path: '/r/app' }])).toEqual([
      'app here',
      'gone'
    ])
  })

  it('keep a line for a repo not on this machine', () => {
    const current = '- app：/old/app。\n- gone：/somewhere。'
    expect(repoSection(['app', 'gone'], current, [app])).toBe(
      `${repoPointerLine(app)}\n- gone：/somewhere。`
    )
    expect(repoSection([], current, [app])).toBe('（暂无）')
  })

  it('drop the ids an older Passero wrote', () => {
    const old =
      '- app：/r/app（Orca 里的仓库 id：r1）\n- gone：/far（Orca 里的仓库 id：r2）\n自己写的'
    expect(withoutRepoIds(old, [app])).toBe(`${repoPointerLine(app)}\n- gone：/far。\n自己写的`)
  })

  it('say what a repo is in its README’s first sentence, or nothing', () => {
    expect(
      firstSentence('# app\n\n[![ci](b.svg)](x)\n\n**Voice** pipeline for [Orca](u). More.\n')
    ).toBe('Voice pipeline for Orca')
    expect(firstSentence('# 标题\n\n语音链路（实验）。后面的话。')).toBe('语音链路 实验')
    expect(firstSentence('# repo\n')).toBeNull()
  })
})

describe('memory', () => {
  it('adds and removes lines without touching what the agent wrote', () => {
    const file = '# 记忆\n\n用户的习惯：\n- 早上开会\n- 用 pnpm\n'
    const next = editMemory(file, ['早上开会'], ['周五发版'])
    expect(next).toBe('# 记忆\n\n用户的习惯：\n- 用 pnpm\n- 周五发版\n')
    expect(memoryItems(next)).toEqual(['用 pnpm', '周五发版'])
    expect(editMemory('# 记忆\n\n', [], ['第一条'])).toBe('# 记忆\n\n- 第一条\n')
    expect(editMemory(file, [], [])).toBe(file)
  })
})

it('names no repo id in a new Project file', () => {
  const file = projectAgentsFile(
    {
      name: 'P',
      goal: '',
      instructions: '',
      repos: [{ name: 'app', what: null, path: '/r/app', remote: null }]
    },
    worker
  )
  expect(readField(file, REPOS)).toBe('- app：/r/app。')
  expect(file).not.toMatch(/仓库 id|id:</)
})
