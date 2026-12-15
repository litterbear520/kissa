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
import { bottomDockOf, layoutGroupIds, type BottomDock } from './bottom-panel-layout'
import { isRestoringMainArea, noteMainAreaFocus, restoreMainArea } from './bottom-panel-state'
import {
  rememberPanelRatio,
  setBottomPanelMaximized,
  setPanel,
  useBottomPanelStore
} from './bottom-panel-store'
import { BOTTOM_PANEL_CONTROLS_WIDTH, BottomPanelControls } from './BottomPanelControls'
import './bottom-panel.css'

type TreeProps = React.ComponentProps<typeof TabGroupSplitNodeTree>

const MAX_PANEL_GROUP_IDS = 16

function useOwnedHere(worktreeId: string): boolean {
  const hostId = useAppStore((state) =>
    state.activeWorktreeId === worktreeId ? state.activeWorkspaceExecutionHostId : null
  )
  const snapshot = useWindowOwnershipSnapshot()
  return !isTabWindow() && isWorkspaceOwnedByThisWindow(worktreeId, hostId, snapshot)
}

// Run in the window that owns the shown workspace, so two windows never act on one layout:
// - An empty main area is never saved, and its last tab closing removes it; either way the panel is left as the whole
//   layout, so an empty group goes back above it.
// - Main does not hand a window's empty groups to another window, so a workspace popped out can get its old one back
//   late, as an empty group inside the panel above the terminal; that one closes.
// - The record follows the panel's groups as tabs split them and move out, and a group that takes the focus while
//   hidden is shown, unless it holds the focus only because the main area is coming back.
function useDockKept(worktreeId: string, dock: BottomDock | null, isWorktreeActive: boolean): void {
  const ownedHere = useOwnedHere(worktreeId)
  const acting = isWorktreeActive && ownedHere
  const record = useBottomPanelStore((state) => state.panels[worktreeId])
  const maximized = useBottomPanelStore((state) => state.maximized === worktreeId)
  const activeGroupId = useAppStore((state) => state.activeGroupIdByWorktree[worktreeId])
  const panelIds = dock ? layoutGroupIds(dock.panel).join(' ') : ''
  const mainIds = dock?.main ? layoutGroupIds(dock.main).join(' ') : ''
  const panelAlone = dock !== null && dock.main === null
  const stray =
    dock?.panel.type === 'split' &&
    dock.panel.direction === 'vertical' &&
    dock.panel.first.type === 'leaf'
      ? dock.panel.first.groupId
      : null
  useEffect(() => {
    if (acting && panelAlone && dock) {
      restoreMainArea(worktreeId, dock.panel)
    }
  }, [acting, dock, panelAlone, worktreeId])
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
  useEffect(() => {
    if (!acting || !record || !panelIds) {
      return
    }
    // A frame can show the panel mid-change, so a group missing from it stays; one shown in the main area goes.
    const current = panelIds.split(' ')
    const main = new Set(mainIds.split(' '))
    const others = record.groupIds
      .filter((id) => !main.has(id) && !current.includes(id))
      .slice(-Math.max(0, MAX_PANEL_GROUP_IDS - current.length))
    const next = [...others, ...current]
    if (next.join(' ') !== record.groupIds.join(' ')) {
      setPanel(worktreeId, { ...record, groupIds: next })
    }
  }, [acting, mainIds, panelIds, record, worktreeId])
  useEffect(() => {
    if (!acting || !record || !activeGroupId) {
      return
    }
    if (mainIds.split(' ').includes(activeGroupId)) {
      noteMainAreaFocus(worktreeId, activeGroupId)
    }
    if (
      !record.open &&
      mainIds &&
      !isRestoringMainArea(worktreeId) &&
      panelIds.split(' ').includes(activeGroupId)
    ) {
      setPanel(worktreeId, { ...record, open: true })
    } else if (record.open && maximized && mainIds.split(' ').includes(activeGroupId)) {
      setBottomPanelMaximized(worktreeId, false)
    }
  }, [acting, activeGroupId, mainIds, maximized, panelIds, record, worktreeId])
}

/** The workspace's tab groups, with a bottom panel docked under them when the panel's split is the root. The main
 * area keeps one place in the tree either way, so opening the first panel keeps what its page holds. */
export function BottomDockedSplitTree(props: TreeProps): React.JSX.Element {
  const { layout, worktreeId, isWorktreeActive } = props
  const record = useBottomPanelStore((state) => state.panels[worktreeId])
  const maximized = useBottomPanelStore((state) => state.maximized === worktreeId)
  const storedRatio = useBottomPanelStore((state) => state.ratio)
  const dock = useMemo(() => bottomDockOf(layout, record?.groupIds), [layout, record?.groupIds])
  useDockKept(worktreeId, dock, isWorktreeActive)
  const docked = dock !== null && record !== undefined
  const open = docked && record.open
  const ratio = dock?.ratio ?? storedRatio
  // Hidden parts stay mounted at no height, so every pane overlay finds its group's body and draws nothing.
  const mainFlex = !open ? '1 1 0%' : maximized ? '0 0 var(--app-header-height)' : `${ratio} 1 0%`
  const panelFlex = !open ? '0 0 0%' : maximized ? '1 1 0%' : `${1 - ratio} 1 0%`
  const main = docked ? dock.main : layout
  return (
    <div
      className="flex flex-1 min-w-0 min-h-0 flex-col overflow-hidden"
      data-passero-bottom-dock=""
    >
      <div className="flex min-w-0 min-h-0 overflow-hidden" style={{ flex: mainFlex }}>
        {main ? (
          <TabGroupSplitNodeTree
            {...props}
            layout={main}
            nodePath={docked ? 'first' : ''}
            // A lone main group still shows the new chat page when it empties.
            hasSplitGroups={main.type === 'split'}
          />
        ) : null}
      </div>
      {open && !maximized && dock.main ? (
        <ResizeHandle
          direction="vertical"
          ratio={ratio}
          gutter
          layoutKey={dock.panel}
          onResizeStart={() => appStoreActions.recordFeatureInteraction('terminal-panes')}
          onRatioChange={(next) => rememberPanelRatio(worktreeId, next)}
        />
      ) : null}
      {docked ? (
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
      ) : null}
    </div>
  )
}
