import React, { Suspense, useRef, useState } from 'react'
import { MoreHorizontal } from 'lucide-react'
import type {
  ActivityBarPosition,
  ActiveRightSidebarTab
} from '../../../../shared/ui-chrome/ui-chrome-types'
import type { CheckStatus as CoarseCheckStatus } from '../../../../shared/github/pull-requests/pull-request-types'
import { cn } from '@/lib/class-names'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { DropdownMenu, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { keepPaneFocusPressProps } from '@/lib/overlay-interaction/focus-keeping-press'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { useLatchedOpen } from '@/app-shell/root-surfaces/use-latched-open'
import {
  ACTIVITY_BAR_STATUS_DOT_COLOR,
  type ActivityBarItem
} from '@/components/right-sidebar/activity-bar/activity-bar-buttons'
import { RIGHT_SIDEBAR_HEADER_NO_DRAG_CLASS_NAME } from '@/components/right-sidebar/layout/right-sidebar-titlebar-drag-regions'

type CheckStatus = CoarseCheckStatus | 'cancelled'

const LazyRightSidebarMoreMenuContent = lazyWithRetry(
  () =>
    import('./RightSidebarMoreMenuContent').then((module) => ({
      default: module.RightSidebarMoreMenuContent
    })),
  { reloadKey: 'passero-right-sidebar-more-menu-content' }
)

export type RightSidebarMoreMenuProps = {
  items: ActivityBarItem[]
  arrangementItems: ActivityBarItem[]
  activityBarPosition: ActivityBarPosition
  onChangeActivityBarPosition: (position: ActivityBarPosition) => void
  isBotPage?: boolean
  stripItemIds?: ReadonlySet<string>
  activeTab: ActiveRightSidebarTab
  onSelect: (tab: ActiveRightSidebarTab, fromKeyboard: boolean) => void
  checksStatus?: CheckStatus | null
}

// The plugins page has no web implementation, as the app rail's Plugins entry already knows.
export function canManagePlugins(): boolean {
  return !isWebClientLocation()
}

export function RightSidebarMoreMenu(props: RightSidebarMoreMenuProps): React.JSX.Element | null {
  const { items, activeTab, checksStatus } = props
  const t = useTranslate()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const focusBeforeOpenRef = useRef<Element | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const hasOpenedMenu = useLatchedOpen(menuOpen)
  const holdsActiveTab = items.some((item) => item.id === activeTab)
  const hiddenChecksStatus =
    checksStatus &&
    checksStatus !== 'neutral' &&
    checksStatus !== 'success' &&
    items.some((item) => item.id === 'checks')
      ? checksStatus
      : null
  const hiddenItemStatus = items.some((item) => item.statusIndicator === 'failure')
    ? 'failure'
    : hiddenChecksStatus
  const moreTabsLabel = t(
    'auto.components.right.sidebar.activity.bar.buttons.1fd284e931',
    'More sidebar tabs'
  )

  if (
    !canManagePlugins() &&
    items.length === 0 &&
    !props.arrangementItems.some((i) => i.pluginKey)
  ) {
    return null
  }

  return (
    <DropdownMenu
      open={menuOpen}
      onOpenChange={(open) => {
        if (open) {
          focusBeforeOpenRef.current = document.activeElement
        }
        setMenuOpen(open)
      }}
    >
      <DropdownMenuTrigger asChild>
        <button
          ref={triggerRef}
          type="button"
          {...keepPaneFocusPressProps}
          data-activity-overflow-trigger=""
          data-holds-active-tab={holdsActiveTab ? '' : undefined}
          className={cn(
            'relative flex h-[36px] w-8 shrink-0 items-center justify-center transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
            holdsActiveTab ? 'text-foreground' : 'text-muted-foreground/60',
            RIGHT_SIDEBAR_HEADER_NO_DRAG_CLASS_NAME
          )}
          aria-label={
            hiddenItemStatus === 'failure'
              ? `${moreTabsLabel} — ${t('auto.components.right.sidebar.activityBar.error', 'Error')}`
              : hiddenItemStatus === 'cancelled'
                ? `${moreTabsLabel} — ${t('auto.components.editor.CheckRunDetailsPanel.91a4c7e2b0', 'Cancelled')}`
                : moreTabsLabel
          }
        >
          <MoreHorizontal size={16} />
          {hiddenItemStatus && (
            <div
              className={cn(
                'absolute top-[8px] right-[4px] size-[7px] rounded-full ring-1 ring-[var(--activity-bar-surface,var(--app-canvas))]',
                ACTIVITY_BAR_STATUS_DOT_COLOR[hiddenItemStatus]
              )}
            />
          )}
        </button>
      </DropdownMenuTrigger>
      {hasOpenedMenu ? (
        <Suspense fallback={null}>
          <LazyRightSidebarMoreMenuContent
            {...props}
            triggerRef={triggerRef}
            focusBeforeOpenRef={focusBeforeOpenRef}
          />
        </Suspense>
      ) : null}
    </DropdownMenu>
  )
}
