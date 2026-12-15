import type { ActiveRightSidebarTab } from '../../../../shared/ui-chrome/ui-chrome-types'

export type DetailsSection =
  | 'connectors'
  | 'checks'
  | 'ports'
  | 'changes'
  | 'subagents'
  | 'workspaces'
  | 'pr-checks'

/** The right sidebar tabs that became Details sections; routes to them open Details instead. */
export const DETAILS_SECTION_FOR_TAB: Partial<Record<ActiveRightSidebarTab, DetailsSection>> = {
  checks: 'checks',
  ports: 'ports',
  workspaces: 'workspaces',
  'pr-checks': 'pr-checks'
}

export type SidebarRouteFrame = {
  rightSidebarOpen: boolean
  rightSidebarTab: ActiveRightSidebarTab
  rightSidebarRouteRequestId: number
}

export type DetailsRouteStep = {
  open: boolean
  expand: DetailsSection | null
  /** Written back without a route request, so it never reads as a route to that tab. */
  tab: ActiveRightSidebarTab | null
  openSidebar: boolean
}

/** What a right sidebar store change does to Details; null leaves everything as it is. */
export function detailsRouteStep(
  prev: SidebarRouteFrame,
  next: SidebarRouteFrame,
  detailsOpen: boolean
): DetailsRouteStep | null {
  const routed = next.rightSidebarRouteRequestId !== prev.rightSidebarRouteRequestId
  const section = DETAILS_SECTION_FOR_TAB[next.rightSidebarTab]
  if (section && (routed || next.rightSidebarTab !== prev.rightSidebarTab)) {
    return {
      // A restore (hydration) only shows Details where the sidebar is already open.
      open: routed || next.rightSidebarOpen,
      expand: section,
      tab: DETAILS_SECTION_FOR_TAB[prev.rightSidebarTab] ? 'source-control' : prev.rightSidebarTab,
      openSidebar: routed && !next.rightSidebarOpen
    }
  }
  if (detailsOpen && (routed || (prev.rightSidebarOpen && !next.rightSidebarOpen))) {
    return { open: false, expand: null, tab: null, openSidebar: false }
  }
  return null
}
