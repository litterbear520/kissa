import React, { Suspense } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { TooltipProvider } from '@/components/ui/tooltip'
import { RightSidebarToggle } from '@/app-shell/chrome/RightSidebarToggle'
import { RIGHT_SIDEBAR_HEADER_NO_DRAG_CLASS_NAME } from '@/components/right-sidebar/layout/right-sidebar-titlebar-drag-regions'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { DetailsButton } from './DetailsButton'
import { useDetailsWorkspaceShown } from './details-state'

const DetailsPanel = lazy(() =>
  import('./DetailsPanel').then((module) => ({ default: module.DetailsPanel }))
)

/** The open sidebar's right-hand buttons: Details, then the sidebar toggle. */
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

/** Where the closed sidebar's toggle sits: Details just left of it on a workspace page. */
export function RightSidebarSlotToggle(): React.JSX.Element {
  const workspaceShown = useDetailsWorkspaceShown()
  return (
    <>
      {workspaceShown ? <DetailsButton /> : null}
      <RightSidebarToggle />
    </>
  )
}

/** Details takes the panel space; the sidebar's panels stay mounted underneath, as they do across tabs. */
export function DetailsSlot({
  shown,
  children
}: {
  shown: boolean
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <>
      <div className={shown ? 'hidden' : 'contents'}>{children}</div>
      {shown ? (
        <Suspense fallback={null}>
          <DetailsPanel />
        </Suspense>
      ) : null}
    </>
  )
}

/** The slot's top row while Details shows: no tabs, only Details and the toggle (side layout: a title too). */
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
