import type { ActiveRightSidebarTab } from '../../../../shared/ui-chrome/ui-chrome-types'
import type { SidebarRouteFrame } from '../details/details-route'

/** A bot page's tabs, in their row's order; they keep the right sidebar's ids, which callers route to. */
export const BOT_PAGE_TABS = [
  'bot-activity',
  'bot-chats',
  'bot-people',
  'bot-connectors',
  'explorer'
] as const satisfies readonly ActiveRightSidebarTab[]

export type BotPageTab = (typeof BOT_PAGE_TABS)[number]

/** The page in front: a bot's home, a bot group's home (Home only), or neither. */
export type BotPageKind = 'bot' | 'group' | null

export function isBotPageTab(tab: string): tab is BotPageTab {
  return (BOT_PAGE_TABS as readonly string[]).includes(tab)
}

export function botPageHasTab(page: BotPageKind, tab: BotPageTab): boolean {
  return page === 'bot' || (page === 'group' && tab === 'bot-activity')
}

export type BotPageRouteStep = {
  /** Show this tab on the page in front. */
  select: BotPageTab | null
  /** Written back without a route request, so it never reads as a route to that tab. */
  tab: ActiveRightSidebarTab | null
  open: boolean | null
  /** The sidebar's open state from before a route this step consumed: callers open the sidebar right after routing. */
  openBeforeRoute: boolean | null
}

/**
 * What a right sidebar store change does on a bot page. A route to one of its tabs shows that tab on
 * the page and puts the sidebar back as it was, including the open that follows the route.
 */
export function botPageRouteStep(
  prev: SidebarRouteFrame,
  next: SidebarRouteFrame,
  page: BotPageKind,
  openBeforeRoute: boolean | null
): BotPageRouteStep | null {
  if (next.rightSidebarRouteRequestId !== prev.rightSidebarRouteRequestId) {
    const tab = next.rightSidebarTab
    if (page === null || !isBotPageTab(tab)) {
      return openBeforeRoute === null
        ? null
        : { select: null, tab: null, open: null, openBeforeRoute: null }
    }
    const before = openBeforeRoute ?? prev.rightSidebarOpen
    return {
      select: botPageHasTab(page, tab) ? tab : null,
      tab: tab === prev.rightSidebarTab ? null : prev.rightSidebarTab,
      open: next.rightSidebarOpen === before ? null : before,
      openBeforeRoute: before
    }
  }
  if (openBeforeRoute !== null && next.rightSidebarOpen !== prev.rightSidebarOpen) {
    return {
      select: null,
      tab: null,
      open: next.rightSidebarOpen === openBeforeRoute ? null : openBeforeRoute,
      openBeforeRoute: null
    }
  }
  return null
}
