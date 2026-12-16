import { defineFixture, type ComponentFixture } from '@/component-fixtures/component-fixture'
import { homeActions, type HomeRoute, type RightTab } from '../store'
import { chinese, pressFirst, seed, SidebarFrame } from './prototype-fixture-state'
import { HomePanel } from './HomePanel'

const ROUTER: HomeRoute = { kind: 'router' }
const P1: HomeRoute = { kind: 'project', id: 'p1' }
const P2: HomeRoute = { kind: 'project', id: 'p2' }

function panel(
  route: HomeRoute,
  rightTab: RightTab,
  extra: Parameters<typeof seed>[0] & { open?: string } = {},
  interact?: () => Promise<void>
): ComponentFixture {
  const { open, ...patch } = extra
  return defineFixture({
    width: 362,
    setup: () => {
      seed({ route, rightTab, ...patch })
      if (open) {
        homeActions.openWorker(open)
      }
    },
    interact: async () => {
      await chinese()
      await interact?.()
    },
    render: () => (
      <SidebarFrame height={874}>
        <HomePanel />
      </SidebarFrame>
    )
  })
}

export const routerItems = panel(ROUTER, 'items')
export const routerAskOpen = panel(ROUTER, 'items', { open: 'r4' })
export const projectItems = panel(P1, 'items', { open: 'w11' })
export const projectTwoItems = panel(P2, 'items', { open: 'w22' })
export const routerChats = panel(ROUTER, 'chats')
export const routerConnectors = panel(ROUTER, 'connectors')
export const routerFiles = panel(ROUTER, 'files')
export const routerReport = panel(ROUTER, 'view:report')
export const projectChats = panel(P1, 'chats')
export const projectConnectors = panel(P1, 'connectors')
export const projectFiles = panel(P1, 'files')
export const selecting = panel(ROUTER, 'items', { selected: ['w12', 'r1'] })
export const addViewMenu = panel(ROUTER, 'items', {}, () => pressFirst('[aria-label="添加视图"]'))
export const itemMenu = panel(ROUTER, 'items', {}, () =>
  pressFirst('[data-item="r1"] [data-hp~="more"]')
)
