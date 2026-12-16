// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import type { LeadRecord } from './home-record'
import type { TerminalRow } from './lead-launch'

vi.mock('@/runtime/rpc/calls/runtime-rpc-call', () => ({
  callRuntimeRpc: async () => {
    throw new Error('offline')
  }
}))

const { locateLead } = await import('./lead-launch')

const LEAF = '6f1d2c3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f'
const OTHER_LEAF = '7a2b3c4d-5e6f-4a8b-9c0d-1e2f3a4b5c6d'
const lead = (at: LeadRecord['at']): LeadRecord => ({
  workspaceId: 'ws-router',
  launch: { agent: 'claude', model: null, effort: null, surface: 'terminal' },
  at,
  address: at ? 'term_old' : null,
  runs: []
})
const row = (over: Partial<TerminalRow> = {}): TerminalRow => ({
  handle: 'term_new',
  worktreeId: 'ws-router',
  tabId: 'tab-1',
  leafId: LEAF,
  agentIdentity: 'claude',
  ...over
})

// A Lead whose record lost its place, or kept an old handle and no pane, is still the one running
// there, so a start never opens a second Router or Lead beside it.
it('claims the only terminal running the Lead agent in its workspace', async () => {
  for (const at of [null, { kind: 'terminal', handle: 'term_old', pane: null } as const]) {
    expect(
      await locateLead(lead(at), [row(), row({ handle: 'term_x', worktreeId: 'ws-other' })])
    ).toEqual({
      at: { kind: 'terminal', handle: 'term_new', pane: `tab-1:${LEAF}` },
      address: 'term_new'
    })
  }
})

it('claims nothing when the workspace runs two such terminals, another agent, or none', async () => {
  const twin = row({ handle: 'term_twin', leafId: OTHER_LEAF })
  expect(await locateLead(lead(null), [row(), twin])).toBeNull()
  expect(await locateLead(lead(null), [row({ agentIdentity: 'codex' })])).toBeNull()
  expect(await locateLead(lead(null), [row({ exitCause: 'exit' })])).toBeNull()
})
