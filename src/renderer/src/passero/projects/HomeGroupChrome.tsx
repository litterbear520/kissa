import type React from 'react'
import { DecisionDock } from './panel/DecisionDock'
import { WorkerHeader } from './panel/WorkerHeader'
import { useShownPageTab } from './HomeTabStrip'
import { homeActions, useHomeStore } from './store'
import { activateAndRevealWorktree } from '@/lib/workspace/activation/worktree-activation'
import { useAppStoreFields } from '@/store/use-app-store-keys'

/** The terminal a page shows in this group while it is one pane; split panes keep their headers. */
function useSinglePaneTerminal(worktreeId: string, groupId: string): string | null {
  return useAppStoreFields(
    ['groupsByWorktree', 'unifiedTabsByWorktree', 'terminalLayoutsByTabId'],
    (s) => {
      const group = s.groupsByWorktree[worktreeId]?.find((g) => g.id === groupId)
      const tab = s.unifiedTabsByWorktree[worktreeId]?.find((t) => t.id === group?.activeTabId)
      const root = tab?.contentType === 'terminal' && s.terminalLayoutsByTabId[tab.entityId]?.root
      return root && root.type === 'split'
        ? null
        : tab?.contentType === 'terminal'
          ? tab.entityId
          : null
    }
  )
}

// The page draws its conversation or Worker terminal as the prototype's TUI, without the pane
// header; its split, close and title stay on the terminal's right-click menu and in the workspace.
function PageTerminalStyle({ worktreeId, groupId }: { worktreeId: string; groupId: string }) {
  const tabId = useSinglePaneTerminal(worktreeId, groupId)
  if (!tabId) {
    return null
  }
  const id = `[data-terminal-tab-id="${CSS.escape(tabId)}"]`
  return (
    <style>{`.pane-title-bar${id}{display:none}.terminal-pane-root${id}[data-pane-headers] .pane .xterm-container{height:calc(100% - 2 * var(--pane-padding-y, 4px));margin-top:var(--pane-padding-y, 4px)}`}</style>
  )
}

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
    return (
      <>
        <PageTerminalStyle worktreeId={worktreeId} groupId={groupId} />
        {item ? <WorkerHeader item={item} onOpenExternally={openInWorkspace} /> : null}
      </>
    )
  }
  return <DecisionDock owner={shown.owner} workerId={item?.id} />
}
