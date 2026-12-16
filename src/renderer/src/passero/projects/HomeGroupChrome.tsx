import type React from 'react'
import { DecisionDock } from './panel/DecisionDock'
import { WorkerHeader } from './panel/WorkerHeader'
import { useShownPageTab } from './HomeTabStrip'
import { useHomeStore } from './store'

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
    return item ? <WorkerHeader item={item} /> : null
  }
  return <DecisionDock owner={shown.owner} workerId={item?.id} />
}
