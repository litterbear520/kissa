import { describe, expect, it } from 'vitest'
import type { SidebarRouteFrame } from '../details/details-route'
import { botPageRouteStep } from './bot-page-route'

const closed: SidebarRouteFrame = {
  rightSidebarOpen: false,
  rightSidebarTab: 'source-control',
  rightSidebarRouteRequestId: 4
}

function routeTo(frame: SidebarRouteFrame, tab: SidebarRouteFrame['rightSidebarTab']) {
  return { ...frame, rightSidebarTab: tab, rightSidebarRouteRequestId: 5 }
}

describe('botPageRouteStep', () => {
  it('shows a routed bot tab on the page and undoes the open its caller sends right after', () => {
    const routed = routeTo(closed, 'bot-connectors')
    const step = botPageRouteStep(closed, routed, 'bot', null)
    expect(step).toEqual({
      showOnPage: 'bot-connectors',
      restoreTab: 'source-control',
      restoreOpen: null,
      openBeforeRoute: false
    })
    const written = { ...routed, rightSidebarTab: 'source-control' as const }
    expect(
      botPageRouteStep(
        written,
        { ...written, rightSidebarOpen: true },
        'bot',
        step!.openBeforeRoute
      )
    ).toEqual({ showOnPage: null, restoreTab: null, restoreOpen: false, openBeforeRoute: null })
  })

  it('takes Files on a bot page with the open its route made, and leaves it elsewhere', () => {
    const files = { ...routeTo(closed, 'explorer'), rightSidebarOpen: true }
    expect(botPageRouteStep(closed, files, 'bot', null)).toEqual({
      showOnPage: 'explorer',
      restoreTab: 'source-control',
      restoreOpen: false,
      openBeforeRoute: false
    })
    expect(botPageRouteStep(closed, files, null, null)).toBeNull()
  })

  it('leaves the sidebar alone off bot pages, on other routes and on later opens', () => {
    expect(botPageRouteStep(closed, routeTo(closed, 'bot-activity'), null, null)).toBeNull()
    expect(botPageRouteStep(closed, routeTo(closed, 'vault'), 'bot', null)).toBeNull()
    expect(botPageRouteStep(closed, { ...closed, rightSidebarOpen: true }, 'bot', null)).toBeNull()
  })

  it("puts the sidebar back for a tab a group's page lacks without showing it", () => {
    expect(
      botPageRouteStep(closed, routeTo(closed, 'bot-chats'), 'group', null)?.showOnPage
    ).toBeNull()
    expect(
      botPageRouteStep(closed, routeTo(closed, 'bot-activity'), 'group', null)?.showOnPage
    ).toBe('bot-activity')
  })
})
