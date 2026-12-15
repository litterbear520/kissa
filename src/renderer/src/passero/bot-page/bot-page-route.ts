import type { ActiveRightSidebarTab } from '../../../../shared/ui-chrome/ui-chrome-types'
import type { SidebarRouteFrame } from '../details/details-route'

export const BOT_PAGE_TABS = [
  'bot-activity',
  'bot-chats',
  'bot-people',
  'bot-connectors',
  'explorer'
] as const satisfies readonly ActiveRightSidebarTab[]

export type BotPageTab = (typeof BOT_PAGE_TABS)[number]

export type BotPageKind = 'bot' | 'group' | null

export function isBotPageTab(tab: string): tab is BotPageTab {
  return BOT_PAGE_TABS.some((id) => id === tab)
}

export function botPageHasTab(page: BotPageKind, tab: BotPageTab): boolean {
  return page === 'bot' || (page === 'group' && tab === 'bot-activity')
}

export type BotPageRouteStep = {
  showOnPage: BotPageTab | null
  restoreTab: ActiveRightSidebarTab | null
  restoreOpen: boolean | null
  openBeforeRoute: boolean | null
}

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
        : { showOnPage: null, restoreTab: null, restoreOpen: null, openBeforeRoute: null }
    }
    const before = openBeforeRoute ?? prev.rightSidebarOpen
    return {
      showOnPage: botPageHasTab(page, tab) ? tab : null,
      restoreTab: tab === prev.rightSidebarTab ? null : prev.rightSidebarTab,
      restoreOpen: next.rightSidebarOpen === before ? null : before,
      openBeforeRoute: before
    }
  }
  if (openBeforeRoute !== null && next.rightSidebarOpen !== prev.rightSidebarOpen) {
    return {
      showOnPage: null,
      restoreTab: null,
      restoreOpen: next.rightSidebarOpen === openBeforeRoute ? null : openBeforeRoute,
      openBeforeRoute: null
    }
  }
  return null
}
