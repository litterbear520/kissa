import { describe, expect, it } from 'vitest'
import { detailsRouteStep, type SidebarRouteFrame } from './details-route'

const open: SidebarRouteFrame = {
  rightSidebarOpen: true,
  rightSidebarTab: 'explorer',
  rightSidebarRouteRequestId: 4
}

describe('detailsRouteStep', () => {
  it('turns a route to Checks into Details with Checks expanded, leaving the tab where it was', () => {
    expect(
      detailsRouteStep(
        { ...open, rightSidebarOpen: false },
        { rightSidebarOpen: false, rightSidebarTab: 'checks', rightSidebarRouteRequestId: 5 },
        false
      )
    ).toEqual({ open: true, expand: 'checks', tab: 'explorer', openSidebar: true })
  })

  it('shows a restored Ports tab in Details only where the sidebar is open', () => {
    const restored = { ...open, rightSidebarTab: 'ports' as const }
    expect(detailsRouteStep(open, restored, false)).toEqual({
      open: true,
      expand: 'ports',
      tab: 'explorer',
      openSidebar: false
    })
    expect(
      detailsRouteStep(
        { ...open, rightSidebarOpen: false, rightSidebarTab: 'checks' },
        { ...restored, rightSidebarOpen: false },
        false
      )
    ).toEqual({ open: false, expand: 'ports', tab: 'source-control', openSidebar: false })
  })

  it('leaves Details on a route to another tab or when the sidebar closes, not on its own write-back', () => {
    const toSourceControl = {
      ...open,
      rightSidebarTab: 'source-control' as const,
      rightSidebarRouteRequestId: 5
    }
    expect(detailsRouteStep(open, toSourceControl, true)?.open).toBe(false)
    expect(detailsRouteStep(open, { ...open, rightSidebarOpen: false }, true)?.open).toBe(false)
    expect(detailsRouteStep({ ...open, rightSidebarTab: 'checks' }, { ...open }, true)).toBeNull()
  })
})

it("ui22 temporary failure for the sync dry run", () => expect(1).toBe(2))
