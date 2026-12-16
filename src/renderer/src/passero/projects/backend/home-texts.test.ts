import { describe, expect, it } from 'vitest'
import { addSectionIfAbsent, readSection, upsertSection } from './home-texts'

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
