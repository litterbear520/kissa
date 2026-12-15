import { useEffect } from 'react'
import { useAppStore } from '@/store'
import { useAllTabsElsewhere } from '@/components/terminal/workbench/AllTabsElsewhereNotice'
import { passeroKeepsEmptyWorkspaces } from './empty-workspace-policy'

// Main drops an emptied workspace's last group; Passero keeps the workspace selected, so a group comes back to hold the new chat page.
export function useEmptiedWorkspaceRootGroup(worktreeId: string | null): void {
  const groupless = useAppStore(
    (state) => worktreeId !== null && (state.groupsByWorktree[worktreeId]?.length ?? 0) === 0
  )
  const tabsElsewhere = useAllTabsElsewhere(worktreeId ?? '', groupless)
  useEffect(() => {
    if (worktreeId && groupless && !tabsElsewhere && passeroKeepsEmptyWorkspaces()) {
      // A fresh id: a tab window may still hold the root group's id while this window has none.
      useAppStore.getState().ensureWorktreeRootGroup(worktreeId, undefined, { freshId: true })
    }
  }, [worktreeId, groupless, tabsElsewhere])
}
