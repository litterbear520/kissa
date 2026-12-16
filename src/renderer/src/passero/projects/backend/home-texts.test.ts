import { describe, expect, it } from 'vitest'
import {
  addSectionIfAbsent,
  editMemory,
  editProjectAgents,
  memoryItems,
  readSection,
  readTitle,
  repoSection,
  upsertSection
} from './home-texts'

const USER = [
  '# Home',
  '',
  'My own intro.',
  '',
  '## Lead 的角色',
  '',
  'old role',
  '### kept with the role',
  '',
  '## Notes',
  '',
  'mine, keep me',
  ''
].join('\n')

describe('Home file sections', () => {
  it('replaces only the managed section and keeps every other line of the user’s file', () => {
    const next = upsertSection(USER, 'Lead 的角色', 'new role')
    expect(next).toBe(
      [
        '# Home',
        '',
        'My own intro.',
        '',
        '## Lead 的角色',
        '',
        'new role',
        '',
        '## Notes',
        '',
        'mine, keep me',
        ''
      ].join('\n')
    )
    expect(readSection(next, 'Lead 的角色')).toBe('new role')
    expect(readSection(next, 'Notes')).toBe('mine, keep me')
    expect(addSectionIfAbsent(next, 'Notes', 'replaced')).toBe(next)
    expect(readSection(addSectionIfAbsent(next, '其他仓库', '- a：/a'), '其他仓库')).toBe('- a：/a')
  })
})

describe('settings edits written back to the files they came from', () => {
  const worker = { agent: 'codex', model: 'gpt-5', effort: 'high', surface: 'terminal' as const }

  it('renames the Project and rewrites its sections and role, keeping the user’s own text', () => {
    const before = [
      '# 语音评估',
      '',
      '## 目标',
      '',
      '旧目标',
      '',
      '## Notes',
      '',
      'mine, keep me',
      ''
    ].join('\n')
    const next = editProjectAgents(
      before,
      { name: '语音评估 v2', goal: '新目标', instructions: '', repos: '- app：/r/app' },
      worker
    )
    expect(readTitle(next)).toBe('语音评估 v2')
    expect(readSection(next, '目标')).toBe('新目标')
    expect(readSection(next, '说明')).toBe('（暂无）')
    expect(readSection(next, 'Notes')).toBe('mine, keep me')
    expect(readSection(next, 'Lead 的角色')).toContain('Project「语音评估 v2」')
    expect(readSection(next, 'Lead 的角色')).toContain('--agent codex --model gpt-5 --effort high')
  })

  it('adds and removes memory lines without touching what the agent wrote', () => {
    const file = '# 记忆\n\n用户的习惯：\n- 早上开会\n- 用 pnpm\n'
    const next = editMemory(file, ['早上开会'], ['周五发版'])
    expect(next).toBe('# 记忆\n\n用户的习惯：\n- 用 pnpm\n- 周五发版\n')
    expect(memoryItems(next)).toEqual(['用 pnpm', '周五发版'])
    expect(editMemory('# 记忆\n\n', [], ['第一条'])).toBe('# 记忆\n\n- 第一条\n')
    expect(editMemory(file, [], [])).toBe(file)
  })

  it('keeps a repo line it cannot look up instead of dropping the repo', () => {
    const current = '- app：/old/app（Orca 里的仓库 id：r1）\n- gone：/somewhere'
    const known = [{ name: 'app', path: '/new/app', repoId: 'r1' }]
    expect(repoSection(['app', 'gone'], current, known)).toBe(
      '- app：/new/app（Orca 里的仓库 id：r1）\n- gone：/somewhere'
    )
    expect(repoSection([], current, known)).toBe('（暂无）')
  })
})
