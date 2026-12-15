import { beforeEach, expect, it } from 'vitest'
import {
  readNativeChatComposerDraft,
  updateNativeChatComposerDraft
} from '@/components/native-chat/drafts/native-chat-composer-draft-store'
import {
  moveUnsentPromptToScope,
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

it('carries only its own unsent prompt across targets, past another launcher\'s prompt', () => {
  const prompt = (scope: string): string => readNativeChatComposerDraft(scope).text
  const write = (scope: string, text: string): void =>
    updateNativeChatComposerDraft(scope, { text }, 'immediate')
  write('scope-a', 'mine')
  write('scope-b', 'theirs')
  moveUnsentPromptToScope('new-chat:1', 'scope-a')
  moveUnsentPromptToScope('new-chat:1', 'scope-b')
  moveUnsentPromptToScope('new-chat:1', 'scope-c')
  expect([prompt('scope-a'), prompt('scope-b'), prompt('scope-c')]).toEqual(['', 'theirs', 'mine'])
})
