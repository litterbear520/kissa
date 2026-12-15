import { afterEach, describe, expect, it } from 'vitest'
import { useAppStore } from '@/store'
import { makeVisiblePendingWorktreeCreation } from '@/lib/workspace/creation/pending-worktree-creation.test-fixture'
import { claimNextCreation } from './created-workspaces'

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
