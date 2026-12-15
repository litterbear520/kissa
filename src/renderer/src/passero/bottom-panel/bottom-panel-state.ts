import { create } from 'zustand'
import { useAppStore } from '@/store'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { sendLayoutCommandToOwner } from '@/runtime/workspace-layout/commands/layout-owner-command'
import { setGroupRatioThroughLayoutOwner } from '@/runtime/workspace-layout/commands/tab-group-layout-owner-commands'
import { openNewTerminalTabInWorkspace } from '@/store/terminals/tabs/creation/terminal-active-workspace-creation'
import { focusTerminalTabSurface } from '@/components/terminal-pane/input/focus/focus-terminal-tab-surface'
import { requestNativeChatComposerFocus } from '@/components/native-chat/composer/focus/native-chat-composer-focus-intent'
import { requestActiveTerminalPaneSplit } from '@/components/tab-bar/pane-actions/request-active-terminal-pane-split'
import { closeTerminalTab } from '@/components/terminal/tab-lifecycle/terminal-tab-actions'
import { MIN_SPLIT_RATIO } from '@/components/pane-resize/pane-split-drag-ratio'
import { bottomDockOf, layoutGroupIds, type BottomDock } from './bottom-panel-layout'

/** Per workspace: the group the panel was opened with, and whether it shows. */
type PanelRecord = { groupId: string; open: boolean }

type BottomPanelState = {
  panels: Record<string, PanelRecord>
  /** The main area's share of the height a new panel opens with: the last height dragged. */
  ratio: number
  maximized: string | null
}

const PANELS_KEY = 'passero.bottomPanel.panels'
const RATIO_KEY = 'passero.bottomPanel.ratio'
const DEFAULT_RATIO = 2 / 3

function readJson(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {}
}

function readPanels(): Record<string, PanelRecord> {
  const saved = readJson(PANELS_KEY)
  const panels: Record<string, PanelRecord> = {}
  if (saved && typeof saved === 'object') {
    for (const [worktreeId, record] of Object.entries(saved)) {
      if (typeof record?.groupId === 'string' && typeof record.open === 'boolean') {
        panels[worktreeId] = { groupId: record.groupId, open: record.open }
      }
    }
  }
  return panels
}

function readRatio(): number {
  const saved = readJson(RATIO_KEY)
  return typeof saved === 'number' && saved >= MIN_SPLIT_RATIO && saved <= 1 - MIN_SPLIT_RATIO
    ? saved
    : DEFAULT_RATIO
}

export const useBottomPanelStore = create<BottomPanelState>()(() => ({
  panels: readPanels(),
  ratio: readRatio(),
  maximized: null
}))

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === PANELS_KEY || event.key === RATIO_KEY) {
      useBottomPanelStore.setState({ panels: readPanels(), ratio: readRatio() })
    }
  })
}

function setPanel(worktreeId: string, record: PanelRecord): void {
  // Other windows write the same key; start from what they saved.
  const panels = { ...readPanels(), [worktreeId]: record }
  writeJson(PANELS_KEY, panels)
  useBottomPanelStore.setState((state) => ({
    panels,
    maximized: state.maximized === worktreeId && !record.open ? null : state.maximized
  }))
}

function dockOf(worktreeId: string): BottomDock | null {
  return bottomDockOf(
    useAppStore.getState().layoutByWorktree[worktreeId],
    useBottomPanelStore.getState().panels[worktreeId]?.groupId
  )
}

/** Groups whose panes must not show: a closed panel's, or the main area's under a maximized one. */
export function hiddenGroupIdsKey(
  worktreeId: string,
  dock: BottomDock | null,
  state: BottomPanelState
): string {
  if (!dock) {
    return ''
  }
  if (!state.panels[worktreeId]?.open) {
    return layoutGroupIds(dock.panel).join(' ')
  }
  return state.maximized === worktreeId && dock.main ? layoutGroupIds(dock.main).join(' ') : ''
}

export function rememberPanelRatio(worktreeId: string, ratio: number): void {
  setGroupRatioThroughLayoutOwner(worktreeId, '', ratio)
  writeJson(RATIO_KEY, ratio)
  useBottomPanelStore.setState({ ratio })
}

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

function activePanelGroupId(worktreeId: string, dock: BottomDock): string {
  const active = useAppStore.getState().activeGroupIdByWorktree[worktreeId]
  const ids = layoutGroupIds(dock.panel)
  return active && ids.includes(active) ? active : ids[0]!
}

// Main places an empty group above or below the whole tree, and its frame draws it; `placed` runs once it shows.
// A single-group root goes through the store's own split, which also covers a root main does not hold yet.
function placeRootGroup(
  worktreeId: string,
  groupId: string,
  direction: 'up' | 'down',
  placed: (groupId: string) => void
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
    { apply: () => placed(groupId), asToday: fallback }
  )
  if (!sent) {
    fallback()
  }
}

function createPanel(worktreeId: string): void {
  placeRootGroup(worktreeId, createNonSecureContextUuid(), 'down', (groupId) => {
    setPanel(worktreeId, { groupId, open: true })
    useBottomPanelStore.setState((state) => ({
      maximized: state.maximized === worktreeId ? null : state.maximized
    }))
    useAppStore.getState().focusGroup(worktreeId, groupId)
    rememberPanelRatio(worktreeId, useBottomPanelStore.getState().ratio)
    void openNewTerminalTabInWorkspace(useAppStore.getState, worktreeId, groupId)
  })
}

const restoring = new Set<string>()

/** Puts an empty main area back above a panel left as the whole layout, once per wait for main's answer. */
export function restoreMainArea(worktreeId: string, panelGroupId: string): void {
  if (restoring.has(worktreeId)) {
    return
  }
  restoring.add(worktreeId)
  const settle = (): void => {
    restoring.delete(worktreeId)
  }
  const restored = (): void => {
    settle()
    rememberPanelRatio(worktreeId, useBottomPanelStore.getState().ratio)
  }
  const groupId = createNonSecureContextUuid()
  const sent = sendLayoutCommandToOwner(
    worktreeId,
    { type: 'createEmptyGroup', groupId, split: { besideGroupId: panelGroupId, direction: 'up' } },
    {
      apply: restored,
      asToday: () => {
        settle()
        placeRootGroup(worktreeId, groupId, 'up', restored)
      },
      refused: settle
    }
  )
  if (!sent) {
    settle()
    placeRootGroup(worktreeId, groupId, 'up', restored)
  }
}

export function openBottomPanel(worktreeId: string): void {
  const dock = dockOf(worktreeId)
  if (!dock) {
    createPanel(worktreeId)
    return
  }
  const groupId = activePanelGroupId(worktreeId, dock)
  setPanel(worktreeId, { groupId, open: true })
  focusGroupSurface(worktreeId, groupId)
}

export function closeBottomPanel(worktreeId: string): void {
  const dock = dockOf(worktreeId)
  const record = useBottomPanelStore.getState().panels[worktreeId]
  if (!dock || !record) {
    return
  }
  setPanel(worktreeId, { ...record, open: false })
  const active = useAppStore.getState().activeGroupIdByWorktree[worktreeId]
  if (dock.main && (!active || layoutGroupIds(dock.panel).includes(active))) {
    focusGroupSurface(worktreeId, layoutGroupIds(dock.main)[0]!)
  }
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
}

function activePanelTab(worktreeId: string) {
  const dock = dockOf(worktreeId)
  if (!dock) {
    return null
  }
  const state = useAppStore.getState()
  const groupId = activePanelGroupId(worktreeId, dock)
  const activeTabId = state.groupsByWorktree[worktreeId]?.find(
    (group) => group.id === groupId
  )?.activeTabId
  return {
    groupId,
    tab: state.unifiedTabsByWorktree[worktreeId]?.find((tab) => tab.id === activeTabId) ?? null
  }
}

export function newBottomPanelTerminal(worktreeId: string): void {
  const active = activePanelTab(worktreeId)
  if (active) {
    void openNewTerminalTabInWorkspace(useAppStore.getState, worktreeId, active.groupId)
  }
}

export function splitBottomPanelTerminal(worktreeId: string): void {
  const tab = activePanelTab(worktreeId)?.tab
  if (tab?.contentType === 'terminal') {
    requestActiveTerminalPaneSplit({ tabId: tab.entityId, direction: 'vertical' })
  }
}

export function killBottomPanelTerminal(worktreeId: string): void {
  const tab = activePanelTab(worktreeId)?.tab
  if (tab?.contentType === 'terminal') {
    closeTerminalTab(tab.entityId, { reason: 'user' })
  }
}
