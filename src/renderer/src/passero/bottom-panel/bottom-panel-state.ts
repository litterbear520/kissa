import { useAppStore } from '@/store'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { sendLayoutCommandToOwner } from '@/runtime/workspace-layout/commands/layout-owner-command'
import { openNewTerminalTabInWorkspace } from '@/store/terminals/tabs/creation/terminal-active-workspace-creation'
import { focusTerminalTabSurface } from '@/components/terminal-pane/input/focus/focus-terminal-tab-surface'
import { requestNativeChatComposerFocus } from '@/components/native-chat/composer/focus/native-chat-composer-focus-intent'
import { layoutGroupIds, type BottomDock } from './bottom-panel-layout'
import {
  activePanelGroupId,
  dockOf,
  rememberPanelRatio,
  setPanel,
  useBottomPanelStore
} from './bottom-panel-store'

function focusGroupSurface(worktreeId: string, groupId: string): void {
  const state = useAppStore.getState()
  state.focusGroup(worktreeId, groupId)
  const group = state.groupsByWorktree[worktreeId]?.find((entry) => entry.id === groupId)
  const tab = state.unifiedTabsByWorktree[worktreeId]?.find(
    (entry) => entry.id === group?.activeTabId
  )
  if (tab?.contentType === 'terminal') {
    focusTerminalTabSurface(tab.entityId)
  } else if (tab) {
    requestNativeChatComposerFocus(tab.id, { onlyIfFocusUnclaimed: true })
  }
}

// The main area's group that had focus when the panel took it, so closing gives focus back there.
const returnGroupIds = new Map<string, string>()

/** The main area's group took the focus, by any route; closing the panel gives it back there. */
export function noteMainAreaFocus(worktreeId: string, groupId: string): void {
  returnGroupIds.set(worktreeId, groupId)
}

function rememberReturnGroup(worktreeId: string, panelGroupIds: readonly string[]): void {
  const active = useAppStore.getState().activeGroupIdByWorktree[worktreeId]
  if (active && !panelGroupIds.includes(active)) {
    returnGroupIds.set(worktreeId, active)
  }
}

// Main places an empty group above or below the whole tree, and its frame draws it; `placed` runs once it shows.
// A single-group root goes through the store's own split, which also covers a root main does not hold yet.
function placeRootGroup(
  worktreeId: string,
  groupId: string,
  direction: 'up' | 'down',
  placed: (groupId: string) => void,
  failed: () => void
): void {
  const state = useAppStore.getState()
  const layout = state.layoutByWorktree[worktreeId]
  const ids = layout ? layoutGroupIds(layout) : [state.ensureWorktreeRootGroup(worktreeId)]
  const splitBesideOne = (besideGroupId: string): void => {
    const created = useAppStore
      .getState()
      .createEmptySplitGroup(worktreeId, besideGroupId, direction, {
        activate: direction === 'down'
      })
    if (created) {
      placed(created)
    } else {
      failed()
    }
  }
  if (ids.length === 1) {
    splitBesideOne(ids[0]!)
    return
  }
  const fallback = (): void => splitBesideOne(direction === 'down' ? ids.at(-1)! : ids[0]!)
  const sent = sendLayoutCommandToOwner(
    worktreeId,
    {
      type: 'createEmptyGroup',
      groupId,
      split: { besideGroupId: ids[0]!, besideLastGroupId: ids.at(-1)!, direction }
    },
    { apply: () => placed(groupId), asToday: fallback, refused: failed }
  )
  if (!sent) {
    fallback()
  }
}

const creating = new Set<string>()

function createPanel(worktreeId: string): void {
  if (creating.has(worktreeId)) {
    return
  }
  creating.add(worktreeId)
  rememberReturnGroup(worktreeId, [])
  const panelGroupId = createNonSecureContextUuid()
  const previous = useBottomPanelStore.getState().panels[worktreeId]
  setPanel(worktreeId, { groupIds: [panelGroupId], open: true })
  placeRootGroup(
    worktreeId,
    panelGroupId,
    'down',
    (groupId) => {
      creating.delete(worktreeId)
      const closedMeanwhile = useBottomPanelStore.getState().panels[worktreeId]?.open === false
      setPanel(worktreeId, { groupIds: [groupId], open: !closedMeanwhile })
      useBottomPanelStore.setState((state) => ({
        maximized: state.maximized === worktreeId ? null : state.maximized
      }))
      if (!closedMeanwhile) {
        useAppStore.getState().focusGroup(worktreeId, groupId)
      }
      // An old host may only split beside the last group; leave that split's width alone.
      if (dockOf(worktreeId)?.main) {
        rememberPanelRatio(worktreeId, useBottomPanelStore.getState().ratio)
      }
      void openNewTerminalTabInWorkspace(useAppStore.getState, worktreeId, groupId)
    },
    () => {
      creating.delete(worktreeId)
      setPanel(worktreeId, previous)
    }
  )
}

const restoring = new Set<string>()

/** While the main area comes back, the panel's group holds the focus only because the main area was gone. */
export function isRestoringMainArea(worktreeId: string): boolean {
  return restoring.has(worktreeId)
}

/** Puts an empty main area back above a panel left as the whole layout, once per wait for main's answer. A closed
 * panel gives the focus to it. */
export function restoreMainArea(worktreeId: string, panel: BottomDock['panel']): void {
  if (restoring.has(worktreeId)) {
    return
  }
  restoring.add(worktreeId)
  const settle = (): void => {
    restoring.delete(worktreeId)
  }
  const restored = (mainGroupId: string): void => {
    settle()
    rememberPanelRatio(worktreeId, useBottomPanelStore.getState().ratio)
    if (!useBottomPanelStore.getState().panels[worktreeId]?.open) {
      useAppStore.getState().focusGroup(worktreeId, mainGroupId)
    }
  }
  const ids = layoutGroupIds(panel)
  const groupId = createNonSecureContextUuid()
  const sent = sendLayoutCommandToOwner(
    worktreeId,
    {
      type: 'createEmptyGroup',
      groupId,
      split: {
        besideGroupId: ids[0]!,
        ...(ids.length > 1 ? { besideLastGroupId: ids.at(-1)! } : {}),
        direction: 'up'
      }
    },
    {
      apply: () => restored(groupId),
      asToday: () => placeRootGroup(worktreeId, groupId, 'up', restored, settle),
      refused: settle
    }
  )
  if (!sent) {
    placeRootGroup(worktreeId, groupId, 'up', restored, settle)
  }
}

export function openBottomPanel(worktreeId: string): void {
  const dock = dockOf(worktreeId)
  if (!dock) {
    createPanel(worktreeId)
    return
  }
  const groupIds = layoutGroupIds(dock.panel)
  rememberReturnGroup(worktreeId, groupIds)
  setPanel(worktreeId, { groupIds, open: true })
  focusGroupSurface(worktreeId, activePanelGroupId(worktreeId, dock))
}

export function closeBottomPanel(worktreeId: string): void {
  const dock = dockOf(worktreeId)
  const record = useBottomPanelStore.getState().panels[worktreeId]
  if (!dock || !record) {
    return
  }
  setPanel(worktreeId, { ...record, open: false })
  const active = useAppStore.getState().activeGroupIdByWorktree[worktreeId]
  if (!dock.main || (active && !layoutGroupIds(dock.panel).includes(active))) {
    return
  }
  const mainIds = layoutGroupIds(dock.main)
  const back = returnGroupIds.get(worktreeId)
  focusGroupSurface(worktreeId, back && mainIds.includes(back) ? back : mainIds[0]!)
}

export function toggleBottomPanel(worktreeId: string): void {
  if (dockOf(worktreeId) && useBottomPanelStore.getState().panels[worktreeId]?.open) {
    closeBottomPanel(worktreeId)
  } else {
    openBottomPanel(worktreeId)
  }
}

export function toggleBottomPanelMaximized(worktreeId: string): void {
  const maximized = useBottomPanelStore.getState().maximized === worktreeId
  useBottomPanelStore.setState({ maximized: maximized ? null : worktreeId })
  const dock = dockOf(worktreeId)
  if (!maximized && dock) {
    focusGroupSurface(worktreeId, activePanelGroupId(worktreeId, dock))
  }
}
