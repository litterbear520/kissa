import { useMemo } from 'react'
import { useAppStore } from '@/store'
import { bottomDockOf } from './bottom-panel-layout'
import { hiddenGroupIdsKey, useBottomPanelStore } from './bottom-panel-store'

/** Group ids the bottom panel hides; their active tabs count as background tabs, so terminals keep running unfitted. */
export function useHiddenPanelGroupIds(worktreeId: string): ReadonlySet<string> {
  const layout = useAppStore((state) => state.layoutByWorktree[worktreeId])
  const key = useBottomPanelStore((state) =>
    hiddenGroupIdsKey(worktreeId, bottomDockOf(layout, state.panels[worktreeId]?.groupIds), state)
  )
  return useMemo(() => new Set(key ? key.split(' ') : []), [key])
}
