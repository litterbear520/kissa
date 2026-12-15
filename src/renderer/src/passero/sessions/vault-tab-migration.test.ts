import { describe, expect, it } from 'vitest'
import { createUIStore, makePersistedUI } from '@/store/slices/ui/ui-slice-test-harness'
import { normalizeRightSidebarRoute } from '@/store/slices/right-sidebar/right-sidebar-route'

describe('the removed Agents (vault) right sidebar tab', () => {
  it('opens a saved vault tab as Files', () => {
    const store = createUIStore()
    store.getState().hydratePersistedUI(makePersistedUI({ rightSidebarTab: 'vault' }))
    expect(store.getState().rightSidebarTab).toBe('explorer')
    expect(normalizeRightSidebarRoute('vault').rightSidebarTab).toBe('explorer')
  })
})
