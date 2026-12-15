import { create } from 'zustand'
import { useAppStore } from '@/store'
import { setGroupRatioThroughLayoutOwner } from '@/runtime/workspace-layout/commands/tab-group-layout-owner-commands'
import { MIN_SPLIT_RATIO } from '@/components/pane-resize/pane-split-drag-ratio'
import { bottomDockOf, layoutGroupIds, type BottomDock } from './bottom-panel-layout'

/** Per workspace: the panel's groups and whether it shows. */
type PanelRecord = { groupIds: string[]; open: boolean }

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
      const groupIds = Array.isArray(record?.groupIds)
        ? record.groupIds.filter((id: unknown) => typeof id === 'string')
        : []
      if (groupIds.length > 0 && typeof record.open === 'boolean') {
        panels[worktreeId] = { groupIds, open: record.open }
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

/** Writes the workspace's record; none forgets it. */
export function setPanel(worktreeId: string, record: PanelRecord | undefined): void {
  // Other windows write the same key; start from what they saved.
  const { [worktreeId]: _replaced, ...others } = readPanels()
  const panels = record ? { ...others, [worktreeId]: record } : others
  writeJson(PANELS_KEY, panels)
  useBottomPanelStore.setState((state) => ({
    panels,
    maximized: state.maximized === worktreeId && !record?.open ? null : state.maximized
  }))
}

export function dockOf(worktreeId: string): BottomDock | null {
  return bottomDockOf(
    useAppStore.getState().layoutByWorktree[worktreeId],
    useBottomPanelStore.getState().panels[worktreeId]?.groupIds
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

export function activePanelGroupId(worktreeId: string, dock: BottomDock): string {
  const active = useAppStore.getState().activeGroupIdByWorktree[worktreeId]
  const ids = layoutGroupIds(dock.panel)
  return active && ids.includes(active) ? active : ids[0]!
}

export function setBottomPanelMaximized(worktreeId: string, maximized: boolean): void {
  useBottomPanelStore.setState((state) => ({
    maximized: maximized ? worktreeId : state.maximized === worktreeId ? null : state.maximized
  }))
}
