import { useEffect } from 'react'
import { useAppStore } from '@/store'
import { useAllTabsElsewhere } from '@/components/terminal/workbench/AllTabsElsewhereNotice'
import { passeroKeepsEmptyWorkspaces } from './empty-workspace-policy'

export function useEmptiedWorkspaceRootGroup(worktreeId: string | null): void {
  const groupless = useAppStore(
    (state) => worktreeId !== null && (state.groupsByWorktree[worktreeId]?.length ?? 0) === 0
  )
  const tabsElsewhere = useAllTabsElsewhere(worktreeId ?? '', groupless)
  useEffect(() => {
    if (worktreeId && groupless && !tabsElsewhere && passeroKeepsEmptyWorkspaces()) {
      useAppStore.getState().ensureWorktreeRootGroup(worktreeId, undefined, { freshId: true })
    }
  }, [worktreeId, groupless, tabsElsewhere])
}
