// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import type { NewChatStart } from '../../../../shared/passero/new-chat-launch'
import type { WorkspaceRef } from './new-chat-target'

const launch = vi.hoisted((): { outcome: unknown } => ({ outcome: null }))
vi.mock('@/lib/agent-session/launch/new-tab/launch-agent-in-new-tab', () => ({
  launchAgentInNewTabWithOutcome: () => launch.outcome
}))

const { startNewChatHere } = await import('./new-chat-launch')

const WORKSPACE: WorkspaceRef = { worktreeId: 'wt-paired', hostId: 'runtime:box' }

function firstMessage(surface: 'chat' | 'terminal', prompt: string): NewChatStart {
  return { kind: 'agent', agent: 'pi', surface, prompt, executionHostId: undefined, inputs: {} }
}

it('starts a paired chat without a first message whose result is host-published with no terminal completion', async () => {
  launch.outcome = { surface: { kind: 'host-published' } }
  expect(await startNewChatHere(WORKSPACE, firstMessage('chat', ''), false)).toBe(true)
})

it('starts a paired CLI without a first message only once its terminal opened', async () => {
  launch.outcome = {
    surface: { kind: 'host-published' },
    terminalCompletion: Promise.resolve({ outcome: { status: 'failed', message: 'refused' } })
  }
  expect(await startNewChatHere(WORKSPACE, firstMessage('terminal', ''), false)).toBe(false)

  launch.outcome = {
    surface: { kind: 'host-published' },
    terminalCompletion: Promise.resolve({ outcome: { status: 'created' }, tabId: 'tab-1' })
  }
  expect(await startNewChatHere(WORKSPACE, firstMessage('terminal', ''), false)).toBe(true)
})
