import { beforeEach, expect, it } from 'vitest'
import {
  setGreetingDraftField,
  settleGreetingDraftLaunch,
  useDraftsAcrossRemounts
} from './greeting-draft'

const KEY = 'runtime:box:A'

beforeEach(() => useDraftsAcrossRemounts.setState({}, true))

function startCommand(command: string): void {
  setGreetingDraftField(KEY, 'mode', { kind: 'terminal' })
  setGreetingDraftField(KEY, 'command', command)
  setGreetingDraftField(KEY, 'launching', true)
}

it('clears a draft whose sent command went out', () => {
  startCommand('echo old')
  settleGreetingDraftLaunch(KEY, 'echo old')
  expect(useDraftsAcrossRemounts.getState()[KEY]).toBeUndefined()
})

it('keeps what was typed after the send when a late success arrives', () => {
  startCommand('echo old')
  setGreetingDraftField(KEY, 'command', 'echo newer')
  settleGreetingDraftLaunch(KEY, 'echo old')
  expect(useDraftsAcrossRemounts.getState()[KEY]).toEqual({
    mode: { kind: 'terminal' },
    command: 'echo newer',
    launching: false
  })
})

it('gives a refused command back with the box unlocked', () => {
  startCommand('echo refused')
  settleGreetingDraftLaunch(KEY, null)
  expect(useDraftsAcrossRemounts.getState()[KEY]).toMatchObject({
    command: 'echo refused',
    launching: false
  })
})
