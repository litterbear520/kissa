import { expect, it } from 'vitest'
import { selectSavedWorktreeCardStyle } from '@/store/appearance/worktree-card-style'
import { read, updates } from './web-worktree-card-style-sync'

it('mirrors the host One line choice both ways, and reads a host without it as its saved upstream style', () => {
  const oldHost = read({ experimentalNewWorktreeCardStyle: false }, 'old', true)
  expect(selectSavedWorktreeCardStyle(oldHost)).toBe('classic')
  expect(updates({ passeroWorktreeCardLine: true }, 'old')).toEqual({})

  const lineHost = read({ passeroWorktreeCardLine: true }, 'new', true)
  expect(selectSavedWorktreeCardStyle(lineHost)).toBe('line')
  const classicHost = read(
    { passeroWorktreeCardLine: false, experimentalNewWorktreeCardStyle: false },
    'new',
    true
  )
  expect(selectSavedWorktreeCardStyle(classicHost)).toBe('classic')
  expect(updates({ passeroWorktreeCardLine: false }, 'new')).toEqual({
    passeroWorktreeCardLine: false
  })
})
