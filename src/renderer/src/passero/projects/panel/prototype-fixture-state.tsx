// Shared by this folder's fixtures: the prototype's data and language, and a way to open a Radix menu.
import type React from 'react'
import { i18n, loadRendererUiLanguage } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { loadPrototypeSeed } from '../fixtures/prototype-seed'
import { useHomeStore } from '../store'

type HomeState = ReturnType<typeof useHomeStore.getState>

export function seed(patch: Partial<HomeState> = {}): void {
  loadPrototypeSeed()
  useHomeStore.setState({
    rightTab: 'items',
    closedGroups: ['done'],
    closedDocks: ['router'],
    selected: [],
    tabs: {},
    activeTab: {},
    ...patch
  })
}

export async function chinese(): Promise<void> {
  await loadRendererUiLanguage('zh')
  useAppStore.setState(({ settings }) =>
    settings ? { settings: { ...settings, uiLanguage: 'zh' } } : {}
  )
  await i18n.changeLanguage('zh')
}

/** Radix menus open on pointerdown, not click. */
export async function pressFirst(selector: string): Promise<void> {
  const el = document.querySelector<HTMLElement>(selector)
  el?.dispatchEvent(
    new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'mouse' })
  )
  // Lets the open state paint before the shot.
  await new Promise((resolve) => setTimeout(resolve, 200))
}

export function SidebarFrame({
  height,
  children
}: {
  height?: number
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div
      className="flex flex-col bg-sidebar text-foreground"
      style={height ? { height } : undefined}
    >
      {children}
    </div>
  )
}
