import { useEffect } from 'react'
import { useAppStore } from '@/store'
import { useAllTabsElsewhere } from '@/components/terminal/workbench/AllTabsElsewhereNotice'
import {
  isTabWindow,
  isWorkspaceOwnedByThisWindow,
  useWindowOwnershipSnapshot
} from '@/lib/workspace/ownership/window-ownership-client'
import { passeroKeepsEmptyWorkspaces } from './empty-workspace-policy'

export function useEmptiedWorkspaceRootGroup(worktreeId: string | null): void {
  const groupless = useAppStore(
    (state) => worktreeId !== null && (state.groupsByWorktree[worktreeId]?.length ?? 0) === 0
  )
  const hostId = useAppStore((state) =>
    state.activeWorktreeId === worktreeId ? state.activeWorkspaceExecutionHostId : null
  )
  const snapshot = useWindowOwnershipSnapshot()
  const ownedHere =
    worktreeId !== null &&
    !isTabWindow() &&
    isWorkspaceOwnedByThisWindow(worktreeId, hostId, snapshot)
  const tabsElsewhere = useAllTabsElsewhere(worktreeId ?? '', groupless)
  useEffect(() => {
    if (worktreeId && groupless && ownedHere && !tabsElsewhere && passeroKeepsEmptyWorkspaces()) {
      // A tab window may still hold the root group's id while this window has no group.
      useAppStore.getState().ensureWorktreeRootGroup(worktreeId, undefined, { freshId: true })
    }
  }, [worktreeId, groupless, ownedHere, tabsElsewhere])
}
