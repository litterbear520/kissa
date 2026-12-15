import { expect, it } from 'vitest'
import { buildRuntimeWorktreeCreateParams } from '../../../../renderer/src/store/slices/worktrees/create/worktree-create-payload'
import { WorktreeCreate } from '../../../../shared/rpc-contract/workspaces/worktree-create-params'
import { buildManagedWorktreeCreateArgs } from '../../rpc/methods/workspaces/worktree-create-args'
import { startRuntimeLocalWorktreeTerminals } from './runtime-local-worktree-terminal-startup'
import type { Worktree } from '../../../../shared/worktree/types'

const worktree: Worktree = {
  id: 'repo-1::/tmp/wt',
  repoId: 'repo-1',
  path: '/tmp/wt',
  head: 'abc123',
  branch: 'refs/heads/feature',
  isBare: false,
  isMainWorktree: false,
  displayName: 'feature',
  comment: '',
  linkedIssue: null,
  linkedPR: null,
  linkedLinearIssue: null,
  linkedGitLabMR: null,
  linkedGitLabIssue: null,
  isArchived: false,
  isUnread: false,
  isPinned: false,
  sortOrder: 0,
  lastActivityAt: 0
}

async function hostShellsFor(options: { setupOnly: boolean; callerProvidesSurface?: boolean }) {
  const wire = JSON.parse(
    JSON.stringify(
      buildRuntimeWorktreeCreateParams(
        { repoId: 'repo-1', name: 'feature', options },
        { name: 'feature' }
      )
    )
  )
  const {
    repoSelector: _repo,
    name: _name,
    ...request
  } = buildManagedWorktreeCreateArgs(WorktreeCreate.parse(wire), {})
  let shells = 0
  await startRuntimeLocalWorktreeTerminals({
    request,
    repo: { id: 'repo-1' },
    worktree,
    createdWithAgent: request.createdWithAgent,
    promisedAgentChat: request.promisedAgentChat,
    ports: {
      canSpawn: true,
      createTerminal: async () => {
        shells += 1
        return { handle: `term-${shells}`, worktreeId: worktree.id, title: null }
      },
      pasteDraft: () => {},
      sendFollowup: () => {},
      provision: async () => ({ setupSpawned: false, setupTerminalHandle: null }),
      activate: () => {}
    }
  })
  return shells
}

it('a paired create that opens its own first tab gets no host shell; one that does not still gets one', async () => {
  expect(await hostShellsFor({ setupOnly: true, callerProvidesSurface: true })).toBe(0)
  expect(await hostShellsFor({ setupOnly: true })).toBe(1)
})
