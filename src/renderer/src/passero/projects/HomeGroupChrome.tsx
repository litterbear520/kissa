import type React from 'react'
import { DecisionDock } from './panel/DecisionDock'
import { WorkerHeader } from './panel/WorkerHeader'
import { useShownPageTab } from './HomeTabStrip'
import { homeActions, useHomeStore } from './store'
import { activateAndRevealWorktree } from '@/lib/workspace/activation/worktree-activation'

export function HomeGroupChrome({
  worktreeId,
  groupId,
  edge
}: {
  worktreeId: string
  groupId: string
  edge: 'top' | 'bottom'
}): React.JSX.Element | null {
  const shown = useShownPageTab(worktreeId, groupId)
  const item = useHomeStore((s) =>
    shown && shown.tabId !== 'conv' ? s.items[shown.tabId] : undefined
  )
  if (!shown) {
    return null
  }
  if (edge === 'top') {
    const session = item?.session
    const openInWorkspace = session
      ? () => {
          homeActions.go(null)
          activateAndRevealWorktree(
            session.worktreeId,
            session.hostId ? { executionHostId: session.hostId } : undefined
          )
        }
      : undefined
    return item ? <WorkerHeader item={item} onOpenExternally={openInWorkspace} /> : null
  }
  return <DecisionDock owner={shown.owner} workerId={item?.id} />
}
