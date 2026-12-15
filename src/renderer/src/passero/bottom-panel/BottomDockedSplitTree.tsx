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
import { bottomDockOf, type BottomDock } from './bottom-panel-layout'
import { rememberPanelRatio, restoreMainArea, useBottomPanelStore } from './bottom-panel-state'
import { BOTTOM_PANEL_CONTROLS_WIDTH, BottomPanelControls } from './BottomPanelControls'
import './bottom-panel.css'

type TreeProps = React.ComponentProps<typeof TabGroupSplitNodeTree>

function useOwnedHere(worktreeId: string): boolean {
  const hostId = useAppStore((state) =>
    state.activeWorktreeId === worktreeId ? state.activeWorkspaceExecutionHostId : null
  )
  const snapshot = useWindowOwnershipSnapshot()
  return !isTabWindow() && isWorkspaceOwnedByThisWindow(worktreeId, hostId, snapshot)
}

// An empty main area is never saved, and its last tab closing removes it; either way the panel is left as the whole
// layout, so the window that owns the workspace puts an empty group back above it. Main does not hand a window's
// empty groups to another window, so a workspace popped out can get its old one back late, as an empty group inside
// the panel above the terminal; that one closes.
function useMainAreaKept(
  worktreeId: string,
  layout: TreeProps['layout'],
  dock: BottomDock | null,
  panelGroupId: string | undefined,
  isWorktreeActive: boolean
): void {
  const ownedHere = useOwnedHere(worktreeId)
  const acting = isWorktreeActive && ownedHere
  const panelAlone = layout.type === 'leaf' && layout.groupId === panelGroupId
  const stray =
    dock?.panel.type === 'split' &&
    dock.panel.direction === 'vertical' &&
    dock.panel.first.type === 'leaf'
      ? dock.panel.first.groupId
      : null
  useEffect(() => {
    if (acting && panelAlone && panelGroupId) {
      restoreMainArea(worktreeId, panelGroupId)
    }
  }, [acting, panelAlone, panelGroupId, worktreeId])
  useEffect(() => {
    if (!acting || !stray) {
      return
    }
    const state = useAppStore.getState()
    const empty =
      state.groupsByWorktree[worktreeId]?.find((group) => group.id === stray)?.tabOrder.length === 0
    if (empty && !state.splitLandingGroupIds[stray]) {
      state.closeEmptyGroup(worktreeId, stray)
    }
  }, [acting, stray, worktreeId])
}

/** The workspace's tab groups, with a bottom panel docked under them when the panel's split is the root. */
export function BottomDockedSplitTree(props: TreeProps): React.JSX.Element {
  const { layout, worktreeId, isWorktreeActive } = props
  const record = useBottomPanelStore((state) => state.panels[worktreeId])
  const maximized = useBottomPanelStore((state) => state.maximized === worktreeId)
  const storedRatio = useBottomPanelStore((state) => state.ratio)
  const dock = useMemo(() => bottomDockOf(layout, record?.groupId), [layout, record?.groupId])
  useMainAreaKept(worktreeId, layout, dock, record?.groupId, isWorktreeActive)
  if (!dock || !record) {
    return <TabGroupSplitNodeTree {...props} />
  }
  const ratio = dock.ratio ?? storedRatio
  const { open } = record
  const showsSeam = open && !maximized && dock.main !== null
  // Hidden parts stay mounted at no height, so every pane overlay finds its group's body and draws nothing.
  const mainFlex = !open ? '1 1 0%' : maximized ? '0 0 var(--app-header-height)' : `${ratio} 1 0%`
  const panelFlex = !open ? '0 0 0%' : maximized ? '1 1 0%' : `${1 - ratio} 1 0%`
  return (
    <div
      className="flex flex-1 min-w-0 min-h-0 flex-col overflow-hidden"
      data-passero-bottom-dock=""
    >
      <div className="flex min-w-0 min-h-0 overflow-hidden" style={{ flex: mainFlex }}>
        {dock.main ? (
          <TabGroupSplitNodeTree
            {...props}
            layout={dock.main}
            nodePath="first"
            // A lone main group still shows the new chat page when it empties.
            hasSplitGroups={dock.main.type === 'split'}
          />
        ) : null}
      </div>
      {showsSeam ? (
        <ResizeHandle
          direction="vertical"
          ratio={ratio}
          gutter
          layoutKey={dock.panel}
          onResizeStart={() => appStoreActions.recordFeatureInteraction('terminal-panes')}
          onRatioChange={(next) => rememberPanelRatio(worktreeId, next)}
        />
      ) : null}
      <div
        // The panel's own buttons stand in for the strip's new-tab menu and pane actions.
        className="relative flex min-w-0 min-h-0 overflow-hidden [&_[data-contextual-tour-target=tab-create-menu]]:hidden [&_[data-pane-actions-menu-trigger]]:hidden"
        style={{ flex: panelFlex }}
        inert={!open}
        aria-hidden={!open}
        data-passero-bottom-panel={open ? '' : 'closed'}
      >
        <TabGroupSplitNodeTree
          {...props}
          layout={dock.panel}
          nodePath={dock.main ? 'second' : ''}
          hasSplitGroups
          reservedTopRightWidth={BOTTOM_PANEL_CONTROLS_WIDTH}
        />
        {open ? <BottomPanelControls worktreeId={worktreeId} maximized={maximized} /> : null}
      </div>
    </div>
  )
}
