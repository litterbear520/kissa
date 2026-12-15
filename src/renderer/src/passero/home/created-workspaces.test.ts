import { afterEach, describe, expect, it } from 'vitest'
import { useAppStore } from '@/store'
import { makeWorktree } from '@/store/slices/worktrees/worktree.test-fixture'
import { makeVisiblePendingWorktreeCreation } from '@/lib/workspace/creation/pending-worktree-creation.test-fixture'
import {
  claimNextCreation,
  launchWhenCreated,
  notifyPasseroWorkspaceCreated
} from './created-workspaces'
import type { WorkspaceRef } from './new-chat-target'

const initial = useAppStore.getState()
afterEach(() => useAppStore.setState(initial, true))

function addPending(creationId: string): void {
  useAppStore.setState((state) => ({
    pendingWorktreeCreations: {
      ...state.pendingWorktreeCreations,
      [creationId]: makeVisiblePendingWorktreeCreation(creationId)
    }
  }))
}

describe('claimNextCreation', () => {
  it('claims the creation its submit started while another submit starts one around it', () => {
    const first = claimNextCreation()
    const second = claimNextCreation()
    addPending('second')
    second.onCreated()
    addPending('first')
    first.onCreated()
    addPending('third')
    expect(first.finish()).toBe('first')
    expect(second.finish()).toBe('second')
  })

  it('claims nothing when the submit stopped before creating', () => {
    const claim = claimNextCreation()
    addPending('someone-else')
    expect(claim.finish()).toBeNull()
  })

  it('drops a claim whose creation is already gone', () => {
    const claim = claimNextCreation()
    addPending('mine')
    claim.onCreated()
    useAppStore.setState({ pendingWorktreeCreations: {} })
    expect(claim.finish()).toBeNull()
  })
})

describe('notifyPasseroWorkspaceCreated', () => {
  it.each([
    ['a paired server that calls itself local', 'local', 'runtime:box', 'runtime:box'],
    ['an SSH host reached through a paired server', 'ssh:box', 'runtime:hub', 'ssh:box'],
    ['this computer', undefined, 'local', 'local']
  ] as const)(
    'hands over the host the catalog files a workspace from %s under',
    (_, reported, created, filed) => {
      const seen: WorkspaceRef[] = []
      addPending('c')
      void launchWhenCreated('c', async (workspace) => seen.push(workspace) > 0)
      notifyPasseroWorkspaceCreated('c', { id: 'W', hostId: reported }, created, true)
      expect(seen).toEqual([{ worktreeId: 'W', hostId: filed }])
    }
  )
})

describe('launchWhenCreated', () => {
  async function stateAfterPendingJobs(launch: Promise<boolean>): Promise<boolean | 'waiting'> {
    let result: boolean | 'waiting' = 'waiting'
    void launch.then((launched) => {
      result = launched
    })
    for (let job = 0; job < 10; job++) {
      await Promise.resolve()
    }
    return result
  }

  function finishCreation(creationId: string, worktreeId: string): void {
    useAppStore.setState((state) => {
      const { [creationId]: _done, ...pending } = state.pendingWorktreeCreations
      return {
        pendingWorktreeCreations: pending,
        worktreesByRepo: {
          ...state.worktreesByRepo,
          repo: [
            ...(state.worktreesByRepo.repo ?? []),
            makeWorktree({ id: worktreeId, repoId: 'repo' })
          ]
        }
      }
    })
  }

  function failCreation(creationId: string): void {
    useAppStore.setState((state) => ({
      pendingWorktreeCreations: {
        ...state.pendingWorktreeCreations,
        [creationId]: {
          ...state.pendingWorktreeCreations[creationId]!,
          status: 'error',
          error: 'no disk'
        }
      }
    }))
  }

  it.each([
    ['is cancelled', () => useAppStore.setState({ pendingWorktreeCreations: {} })],
    [
      'fails and is dismissed',
      () => {
        failCreation('c')
        useAppStore.setState({ pendingWorktreeCreations: {} })
      }
    ]
  ])('gives the launch back when the creation %s, and never runs it later', async (_, end) => {
    addPending('c')
    const runs: string[] = []
    const launch = launchWhenCreated('c', async (workspace) => runs.push(workspace.worktreeId) > 0)
    expect(await stateAfterPendingJobs(launch)).toBe('waiting')
    end()
    expect(await stateAfterPendingJobs(launch)).toBe(false)
    notifyPasseroWorkspaceCreated('c', { id: 'W' }, 'local', true)
    expect(runs).toEqual([])
  })

  it('gives the launch back when a failed creation is dismissed after another workspace joined the project', async () => {
    addPending('c')
    const runs: string[] = []
    const launch = launchWhenCreated('c', async (workspace) => runs.push(workspace.worktreeId) > 0)
    failCreation('c')
    addPending('other')
    finishCreation('other', 'Q')
    useAppStore.setState({ pendingWorktreeCreations: {} })
    expect(await stateAfterPendingJobs(launch)).toBe(false)
    expect(runs).toEqual([])
  })

  it('runs the launch once when a failed creation is retried and succeeds', async () => {
    addPending('c')
    const runs: string[] = []
    const launch = launchWhenCreated('c', async (workspace) => runs.push(workspace.worktreeId) > 0)
    failCreation('c')
    expect(await stateAfterPendingJobs(launch)).toBe('waiting')
    addPending('c')
    finishCreation('c', 'W')
    notifyPasseroWorkspaceCreated('c', { id: 'W' }, 'local', true)
    notifyPasseroWorkspaceCreated('c', { id: 'W' }, 'local', true)
    expect(await stateAfterPendingJobs(launch)).toBe(true)
    expect(runs).toEqual(['W'])
  })

  it('waits through a finished creation and resolves with what its launch did', async () => {
    addPending('c')
    const launch = launchWhenCreated('c', async () => false)
    finishCreation('c', 'W')
    expect(await stateAfterPendingJobs(launch)).toBe('waiting')
    notifyPasseroWorkspaceCreated('c', { id: 'W' }, 'local', true)
    expect(await stateAfterPendingJobs(launch)).toBe(false)
  })
})
