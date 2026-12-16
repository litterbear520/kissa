import { useHomePanelShown } from '../projects/HomeRightSidebar'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useCallback } from 'react'
import { create } from 'zustand'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import {
  selectRightSidebarOwnerWorktreeId,
  selectWorktreeCreationSurfaceShown
} from '@/lib/workspace/creation/worktree-creation-surface'
import { useBotForWorkspace, useBotGroupForWorkspace } from '@/components/bots/bot-workspace'
import { detailsRouteStep, type DetailsRouteStep, type DetailsSection } from './details-route'

export type { DetailsSection } from './details-route'

type DetailsState = {
  open: boolean
  expanded: Record<DetailsSection, boolean>
  connectorsOpens: number
}

const EXPANDED_KEY = 'passero.details.expanded'
const DEFAULT_EXPANDED: DetailsState['expanded'] = {
  connectors: false,
  checks: false,
  ports: false,
  changes: true,
  subagents: false,
  workspaces: false,
  'pr-checks': false
}

function isDetailsSection(key: string): key is DetailsSection {
  return Object.hasOwn(DEFAULT_EXPANDED, key)
}

function readExpanded(): DetailsState['expanded'] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(EXPANDED_KEY) ?? 'null')
    if (!saved || typeof saved !== 'object') {
      return DEFAULT_EXPANDED
    }
    const expanded = { ...DEFAULT_EXPANDED }
    for (const [section, value] of Object.entries(saved)) {
      if (isDetailsSection(section) && typeof value === 'boolean') {
        expanded[section] = value
      }
    }
    return expanded
  } catch {
    return DEFAULT_EXPANDED
  }
}

function writeExpanded(expanded: DetailsState['expanded']): void {
  try {
    localStorage.setItem(EXPANDED_KEY, JSON.stringify(expanded))
  } catch {}
}

export const useDetailsStore = create<DetailsState>()(() => ({
  open: false,
  expanded: readExpanded(),
  connectorsOpens: 1
}))

function setExpanded(section: DetailsSection, value: boolean): void {
  const { expanded } = useDetailsStore.getState()
  if (expanded[section] === value) {
    return
  }
  const next = { ...expanded, [section]: value }
  writeExpanded(next)
  useDetailsStore.setState({ expanded: next })
}

export function toggleDetailsSection(section: DetailsSection): void {
  setExpanded(section, !useDetailsStore.getState().expanded[section])
}

export function expandDetailsSection(section: DetailsSection): void {
  setExpanded(section, true)
}

function leaveDetails(): void {
  useDetailsStore.setState({ open: false })
}

export function pressDetailsButton(shown: boolean): void {
  if (shown) {
    appStoreActions.setRightSidebarOpen(false)
    return
  }
  useDetailsStore.setState({ open: true })
  appStoreActions.setRightSidebarOpen(true)
}

// Two frames: the panel may mount (lazily) in the same commit that shows it.
function revealDetailsSection(section: DetailsSection): void {
  requestAnimationFrame(() =>
    requestAnimationFrame(() =>
      document
        .querySelector(`[data-details-section="${section}"]`)
        ?.scrollIntoView({ block: 'nearest' })
    )
  )
}

export function openDetailsConnectors(): void {
  expandDetailsSection('connectors')
  useDetailsStore.setState((state) => ({ open: true, connectorsOpens: state.connectorsOpens + 1 }))
  appStoreActions.setRightSidebarOpen(true)
  revealDetailsSection('connectors')
}

function applyDetailsRouteStep(step: DetailsRouteStep): void {
  if (step.expand) {
    expandDetailsSection(step.expand)
    revealDetailsSection(step.expand)
  }
  if (useDetailsStore.getState().open !== step.open) {
    useDetailsStore.setState({ open: step.open })
  }
  if (step.tab !== null || step.openSidebar) {
    useAppStore.setState({
      ...(step.tab !== null && { rightSidebarTab: step.tab }),
      ...(step.openSidebar && { rightSidebarOpen: true })
    })
  }
}

/** Routes to the tabs Details took over open Details; any other route, or closing the sidebar, leaves it. */
export function installDetailsRouting(): () => void {
  return useAppStore.subscribeKeys(
    ['rightSidebarOpen', 'rightSidebarTab', 'rightSidebarRouteRequestId'],
    (next, prev) => {
      const step = detailsRouteStep(prev, next, useDetailsStore.getState().open)
      if (step) {
        applyDetailsRouteStep(step)
      }
    }
  )
}

export function useDetailsWorkspaceShown(): boolean {
  const ownerId = useAppStore(selectRightSidebarOwnerWorktreeId)
  const bot = useBotForWorkspace(ownerId)
  const group = useBotGroupForWorkspace(ownerId)
  const workspace = useAppStore(
    (s) =>
      s.activeView === 'terminal' &&
      s.activeWorktreeId !== null &&
      !selectWorktreeCreationSurfaceShown(s)
  )
  return workspace && bot === null && group === null
}

/** The Details panel itself is open in the right sidebar. */
export function useDetailsPanelOpen(): boolean {
  const workspaceShown = useDetailsWorkspaceShown()
  const sidebarOpen = useAppStore((s) => s.rightSidebarOpen)
  const open = useDetailsStore((s) => s.open)
  return workspaceShown && sidebarOpen && open
}

/** The right sidebar's Details slot is in use: by Details, or by a Router or Project page's own panel. */
export function useDetailsShown(): boolean {
  const details = useDetailsPanelOpen()
  const sidebarOpen = useAppStoreKey('rightSidebarOpen')
  const home = useHomePanelShown()
  return details || (sidebarOpen && home)
}

export function useRightSidebarToggleLeavingDetails(): () => void {
  const shown = useDetailsPanelOpen()
  return useCallback(() => {
    if (shown) {
      leaveDetails()
      return
    }
    appStoreActions.toggleRightSidebar()
  }, [shown])
}
