import type React from 'react'
import { DecisionDock } from './panel/DecisionDock'
import { WorkerHeader } from './panel/WorkerHeader'
import { useShownPageTab } from './HomeTabStrip'
import { homeActions, useHomeStore } from './store'
import { activateAndRevealWorktree } from '@/lib/workspace/activation/worktree-activation'

/** Passero: on a Router or Project page, an open Worker's bar sits above its pane and the open questions sit
 *  under the conversation, like the composer's strip in the prototype. */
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
    // 在工作区打开: leave the page and show the Worker's own workspace with all its tabs.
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
