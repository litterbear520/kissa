import React, { Suspense, useLayoutEffect } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { TooltipProvider } from '@/components/ui/tooltip'
import { RightSidebarToggle } from '@/app-shell/chrome/RightSidebarToggle'
import { RIGHT_SIDEBAR_HEADER_NO_DRAG_CLASS_NAME } from '@/components/right-sidebar/layout/right-sidebar-titlebar-drag-regions'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { DetailsButton } from './DetailsButton'
import { useDetailsWorkspaceShown } from './details-state'
import { useRightSidebarOnPage } from '../bot-page/right-sidebar-on-bot-page'

const DetailsPanel = lazy(() =>
  import('./DetailsPanel').then((module) => ({ default: module.DetailsPanel }))
)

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
    <>
      {workspaceShown ? <DetailsButton /> : null}
      {toggle}
    </>
  )
}

export function RightSidebarSlotToggle({
  reservesTabStripWidth = false
}: {
  reservesTabStripWidth?: boolean
}): React.JSX.Element | null {
  const workspaceShown = useDetailsWorkspaceShown()
  const sidebarOnPage = useRightSidebarOnPage()
  // Floating over the tab strip, whose right spacer is sized for the toggle alone.
  useLayoutEffect(() => {
    if (!reservesTabStripWidth || !workspaceShown) {
      return
    }
    const root = document.documentElement.style
    root.setProperty('--passero-details-button-width', '32px')
    return () => {
      root.removeProperty('--passero-details-button-width')
    }
  }, [reservesTabStripWidth, workspaceShown])
  if (!sidebarOnPage) {
    return null
  }
  return (
    <>
      {workspaceShown ? <DetailsButton /> : null}
      <RightSidebarToggle />
    </>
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
