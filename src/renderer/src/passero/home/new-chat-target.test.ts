import { afterEach, describe, expect, it } from 'vitest'
import { useAppStore } from '@/store'
import { makeWorktree } from '@/store/slices/worktrees/worktree.test-fixture'
import type { Repo } from '../../../../shared/repository/repo-types'
import { resolveNewChatPlace } from './new-chat-target'

const initial = useAppStore.getState()
afterEach(() => useAppStore.setState(initial, true))

function repo(overrides: Partial<Repo> = {}): Repo {
  return { id: 'R', path: '/src', displayName: 'app', badgeColor: '#000', addedAt: 0, ...overrides }
}

/** One project, and its main workspace, that this app and the SSH host `box` both publish under one id. */
function seedTwin(): void {
  useAppStore.setState({
    repos: [repo(), repo({ connectionId: 'box', executionHostId: 'ssh:box' })],
    worktreesByRepo: {
      R: [
        makeWorktree({ id: 'W', repoId: 'R', path: '/src', hostId: 'local', isMainWorktree: true }),
        makeWorktree({
          id: 'W',
          repoId: 'R',
          path: '/src',
          hostId: 'ssh:box',
          isMainWorktree: true
        })
      ]
    },
    activeWorktreeId: null
  })
}

describe('the new chat page on a project that two hosts publish under one id', () => {
  it.each(['local', 'ssh:box'] as const)('starts in the %s copy the entry named', (hostId) => {
    seedTwin()
    const state = useAppStore.getState()
    const expected = {
      project: { repoId: 'R', hostId },
      location: { kind: 'workspace', workspace: { worktreeId: 'W', hostId } }
    }
    expect(
      resolveNewChatPlace(state, { kind: 'project', project: { repoId: 'R', hostId } })
    ).toEqual(expected)
    expect(
      resolveNewChatPlace(state, { kind: 'workspace', workspace: { worktreeId: 'W', hostId } })
    ).toEqual(expected)
  })

  it('defaults to the host of the selected workspace', () => {
    seedTwin()
    useAppStore.setState({ activeWorktreeId: 'W', activeWorkspaceExecutionHostId: 'ssh:box' })
    expect(resolveNewChatPlace(useAppStore.getState(), { kind: 'default' }).project).toEqual({
      repoId: 'R',
      hostId: 'ssh:box'
    })
  })
})
