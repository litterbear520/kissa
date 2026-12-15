// @vitest-environment happy-dom
import { DndContext } from '@dnd-kit/core'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { useAppStore } from '@/store/index'
import type { ActivityBarItem } from '@/components/right-sidebar/activity-bar/activity-bar-buttons'
import { RightSidebarTopActivityBar } from '@/components/right-sidebar/activity-bar/right-sidebar-top-activity-bar'
import { usePasseroRightSidebarItems } from './use-passero-right-sidebar-items'
import { readSeenPluginTabs, writeSeenPluginTabs } from './plugin-tab-pins'

const explorer: ActivityBarItem = {
  id: 'explorer',
  title: 'Explorer',
  icon: () => null,
  shortcut: ''
}
const fleet: ActivityBarItem = {
  id: 'plugin:fleet/monitor',
  pluginKey: 'fleet',
  title: 'Fleet',
  icon: () => null,
  shortcut: ''
}
const ports: ActivityBarItem = {
  id: 'plugin:ports/forward',
  pluginKey: 'ports',
  title: 'Ports',
  icon: () => null,
  shortcut: ''
}
const items = [explorer, fleet, ports]

function RightSidebarUnderTest({ visibleItems }: { visibleItems: ActivityBarItem[] }) {
  usePasseroRightSidebarItems(items, false)
  return (
    <DndContext>
      <RightSidebarTopActivityBar
        hasDesktopWindowChrome={false}
        topActivityStripRef={vi.fn()}
        topActivityLayout={{ visibleItems, overflowItems: [], compactIds: new Set() }}
        effectiveTab="explorer"
        onSelectTab={vi.fn()}
        checksStatus={null}
        closeButton={null}
        activityBarPosition="top"
        onChangeActivityBarPosition={vi.fn()}
        arrangementItems={items}
        isBotPage={false}
      />
    </DndContext>
  )
}

function openMenuOn(name: string): void {
  const button = screen.getByRole('button', { name })
  button.focus()
  fireEvent.keyDown(button, { key: 'F10', shiftKey: true })
}

beforeAll(async () => {
  await import('@/components/right-sidebar/activity-bar/activity-bar-position-menu')
})

beforeEach(() => {
  writeSeenPluginTabs(['plugin:fleet/monitor', 'plugin:ports/forward'])
  useAppStore.setState({
    persistedUIReady: true,
    activityBarOrder: ['plugin:fleet/monitor', 'explorer', 'plugin:ports/forward'],
    activityBarBotOrder: [],
    activityBarHidden: ['plugin:ports/forward'],
    rightSidebarEffectiveTab: null
  })
})

afterEach(() => {
  cleanup()
  localStorage.clear()
})

it('Reset tab order puts every plugin tab back under More, pinned ones included', async () => {
  render(<RightSidebarUnderTest visibleItems={[fleet, explorer]} />)
  openMenuOn('Explorer')
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Reset tab order' }))

  await waitFor(() =>
    expect(useAppStore.getState().activityBarHidden).toEqual([
      'plugin:fleet/monitor',
      'plugin:ports/forward'
    ])
  )
  expect(useAppStore.getState().activityBarOrder).toEqual([])
  expect(readSeenPluginTabs()).toEqual(['plugin:fleet/monitor', 'plugin:ports/forward'])
})

it('pinning the last hidden plugin keeps it pinned', async () => {
  render(<RightSidebarUnderTest visibleItems={[fleet, explorer]} />)
  openMenuOn('Explorer')
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Show Ports' }))

  await Promise.resolve()
  expect(useAppStore.getState().activityBarHidden).toEqual([])
})
