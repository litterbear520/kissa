import type React from 'react'
import { useEffect, useMemo } from 'react'
import { TabGroupSplitNodeTree } from '@/components/tab-group/TabGroupSplitNodeTree'
import { ResizeHandle } from '@/components/pane-resize/PaneSplitResizeHandle'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import {
  isTabWindow,
  isWorkspaceOwnedByThisWindow,
  useWindowOwnershipSnapshot
} from '@/lib/workspace/ownership/window-ownership-client'
import { bottomDockOf } from './bottom-panel-layout'
import { rememberPanelRatio, restoreMainArea, useBottomPanelStore } from './bottom-panel-state'
import { BOTTOM_PANEL_CONTROLS_WIDTH, BottomPanelControls } from './BottomPanelControls'

type TreeProps = React.ComponentProps<typeof TabGroupSplitNodeTree>

// An empty main area is never saved, and its last tab closing removes it; either way the panel is left as the
// whole layout, so the window that owns the workspace puts an empty group back above it.
function useMainAreaKept(
  worktreeId: string,
  layout: TreeProps['layout'],
  panelGroupId: string | undefined,
  isWorktreeActive: boolean
): void {
  const panelAlone = layout.type === 'leaf' && layout.groupId === panelGroupId
  const hostId = useAppStore((state) =>
    state.activeWorktreeId === worktreeId ? state.activeWorkspaceExecutionHostId : null
  )
  const snapshot = useWindowOwnershipSnapshot()
  const ownedHere = !isTabWindow() && isWorkspaceOwnedByThisWindow(worktreeId, hostId, snapshot)
  useEffect(() => {
    if (!panelAlone || !panelGroupId || !isWorktreeActive || !ownedHere) {
      return
    }
    restoreMainArea(worktreeId, panelGroupId)
  }, [isWorktreeActive, ownedHere, panelAlone, panelGroupId, worktreeId])
}

/** The workspace's tab groups, with a bottom panel docked under them when the panel's split is the root. */
export function BottomDockedSplitTree(props: TreeProps): React.JSX.Element {
  const { layout, worktreeId, isWorktreeActive } = props
  const record = useBottomPanelStore((state) => state.panels[worktreeId])
  const maximized = useBottomPanelStore((state) => state.maximized === worktreeId)
  const dock = useMemo(() => bottomDockOf(layout, record?.groupId), [layout, record?.groupId])
  useMainAreaKept(worktreeId, layout, record?.groupId, isWorktreeActive)
  if (!dock || !record) {
    return <TabGroupSplitNodeTree {...props} />
  }
  const showMain = !(record.open && maximized)
  return (
    <div className="flex flex-1 min-w-0 min-h-0 flex-col overflow-hidden">
      {showMain ? (
        <div
          className="flex min-w-0 min-h-0 overflow-hidden"
          style={{ flex: record.open ? `${dock.ratio} 1 0%` : '1 1 0%' }}
        >
          <TabGroupSplitNodeTree
            {...props}
            layout={dock.main}
            nodePath="first"
            // A lone main group still shows the new chat page when it empties.
            hasSplitGroups={dock.main.type === 'split'}
          />
        </div>
      ) : null}
      {record.open && showMain ? (
        <ResizeHandle
          direction="vertical"
          ratio={dock.ratio}
          gutter
          layoutKey={dock.panel}
          onResizeStart={() => appStoreActions.recordFeatureInteraction('terminal-panes')}
          onRatioChange={(ratio) => rememberPanelRatio(worktreeId, ratio)}
        />
      ) : null}
      {record.open ? (
        <div
          // The panel's own buttons stand in for the strip's new-tab menu and pane actions.
          className="relative flex min-w-0 min-h-0 overflow-hidden [&_[data-contextual-tour-target=tab-create-menu]]:hidden [&_[data-pane-actions-menu-trigger]]:hidden"
          style={{ flex: showMain ? `${1 - dock.ratio} 1 0%` : '1 1 0%' }}
          data-passero-bottom-panel=""
        >
          <TabGroupSplitNodeTree
            {...props}
            layout={dock.panel}
            nodePath="second"
            hasSplitGroups
            reservedTopRightWidth={BOTTOM_PANEL_CONTROLS_WIDTH}
          />
          <BottomPanelControls worktreeId={worktreeId} maximized={maximized} />
        </div>
      ) : null}
    </div>
  )
}
