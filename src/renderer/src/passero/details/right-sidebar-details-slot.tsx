import React, { Suspense, useLayoutEffect } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { TooltipProvider } from '@/components/ui/tooltip'
import { RightSidebarToggle } from '@/app-shell/chrome/RightSidebarToggle'
import { RIGHT_SIDEBAR_HEADER_NO_DRAG_CLASS_NAME } from '@/components/right-sidebar/layout/right-sidebar-titlebar-drag-regions'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { DetailsButton } from './DetailsButton'
import { BottomPanelButton } from '../bottom-panel/BottomPanelButton'
import { useDetailsPanelOpen, useDetailsWorkspaceShown } from './details-state'
import { HomePanelBody, HomePanelHeader } from '../projects/panel/HomePanel'
import { useRightSidebarHasTabs } from '../bot-page/right-sidebar-on-bot-page'

const DetailsPanel = lazy(() =>
  import('./DetailsPanel').then((module) => ({ default: module.DetailsPanel }))
)

const SLOT_BUTTON_PX = 28
const SLOT_GAP_PX = 4
const TAB_STRIP_END_PADDING_PX = 6

function SlotButtonRow({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="flex items-center gap-1 [&>.sidebar-toggle]:size-7 [&>.sidebar-toggle]:rounded-md! [&>.sidebar-toggle]:p-0!">
      {children}
    </div>
  )
}

export function RightSidebarSlotButtons({
  toggle
}: {
  toggle: React.ReactNode
}): React.JSX.Element | null {
  const workspaceShown = useDetailsWorkspaceShown()
  if (!toggle) {
    return null
  }
  return (
    <SlotButtonRow>
      {workspaceShown ? <DetailsButton /> : null}
      {toggle}
    </SlotButtonRow>
  )
}

export function RightSidebarSlotToggle({
  reservesTabStripWidth = false
}: {
  reservesTabStripWidth?: boolean
}): React.JSX.Element | null {
  const workspaceShown = useDetailsWorkspaceShown()
  const sidebarHasTabs = useRightSidebarHasTabs()
  // Floating over the tab strip, whose right spacer is sized for the toggle alone.
  useLayoutEffect(() => {
    if (!reservesTabStripWidth || !workspaceShown) {
      return
    }
    const root = document.documentElement.style
    root.setProperty(
      '--passero-details-button-width',
      `${2 * (SLOT_BUTTON_PX + SLOT_GAP_PX) - TAB_STRIP_END_PADDING_PX}px`
    )
    return () => {
      root.removeProperty('--passero-details-button-width')
    }
  }, [reservesTabStripWidth, workspaceShown])
  if (!sidebarHasTabs) {
    return null
  }
  return (
    <SlotButtonRow>
      {workspaceShown ? <DetailsButton /> : null}
      {workspaceShown ? <BottomPanelButton /> : null}
      <RightSidebarToggle />
    </SlotButtonRow>
  )
}

// The sidebar's panels unmount under Details as they do when it closes, so they stop polling and watching.
export function DetailsSlot({
  shown,
  children
}: {
  shown: boolean
  children: React.ReactNode
}): React.JSX.Element {
  const details = useDetailsPanelOpen()
  if (shown && !details) {
    return <HomePanelBody />
  }
  return shown ? (
    <Suspense fallback={null}>
      <DetailsPanel />
    </Suspense>
  ) : (
    <>{children}</>
  )
}

export function DetailsSlotHeader({
  side,
  buttons
}: {
  side: boolean
  buttons: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const details = useDetailsPanelOpen()
  if (!details) {
    return <HomePanelHeader trailing={buttons} />
  }
  return (
    <div
      className={cn(
        'flex h-(--app-header-height) min-h-(--app-header-height) items-center overflow-hidden border-b border-sidebar-border right-sidebar-header-drag',
        side ? 'justify-between px-3 right-sidebar-header-side-inset' : 'right-sidebar-header-inset'
      )}
    >
      {side ? (
        <span className="min-w-0 truncate text-[11px] font-semibold uppercase tracking-wider text-foreground">
          {t('passero.details.title', 'Details')}
        </span>
      ) : null}
      <TooltipProvider>
        <div
          className={cn(
            'ml-auto flex shrink-0 items-center',
            !side && 'pr-1',
            RIGHT_SIDEBAR_HEADER_NO_DRAG_CLASS_NAME
          )}
        >
          {buttons}
        </div>
      </TooltipProvider>
    </div>
  )
}

// With the sidebar open, Details and its toggle sit in the sidebar's header; the bottom panel button stays on the tab strip.
export function TabStripSlotButtons({ shown }: { shown: boolean }): React.JSX.Element | null {
  const workspaceShown = useDetailsWorkspaceShown()
  return shown && workspaceShown ? (
    <div className="flex shrink-0 items-center pr-2">
      <SlotButtonRow>
        <BottomPanelButton />
      </SlotButtonRow>
    </div>
  ) : null
}
