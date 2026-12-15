import React from 'react'
import { PinOff } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { ContextMenu, ContextMenuTrigger } from '@/components/ui/context-menu'
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { ActivityBarPositionMenu } from '@/components/right-sidebar/activity-bar/activity-bar-position-menu'
import {
  ACTIVITY_BAR_STATUS_DOT_COLOR,
  openKeyboardContextMenu,
  type ActivityBarItem
} from '@/components/right-sidebar/activity-bar/activity-bar-buttons'
import {
  activityItemAriaLabel,
  activityItemStatus,
  type ActivityItemStatus
} from '@/components/right-sidebar/activity-bar/activity-bar-item-names'
import { canManagePlugins, type RightSidebarMoreMenuProps } from './RightSidebarMoreMenu'

function StatusDot({ status }: { status: ActivityItemStatus | null | undefined }): React.ReactNode {
  return status && status !== 'neutral' ? (
    <span
      className={cn('ml-auto size-2 rounded-full', ACTIVITY_BAR_STATUS_DOT_COLOR[status])}
      aria-hidden="true"
    />
  ) : null
}

export type RightSidebarMoreMenuContentProps = RightSidebarMoreMenuProps & {
  triggerRef: React.RefObject<HTMLButtonElement | null>
  focusBeforeOpenRef: React.RefObject<Element | null>
}

export function RightSidebarMoreMenuContent({
  items,
  activeTab,
  onSelect,
  checksStatus,
  arrangementItems,
  activityBarPosition,
  onChangeActivityBarPosition,
  isBotPage,
  stripItemIds,
  triggerRef,
  focusBeforeOpenRef
}: RightSidebarMoreMenuContentProps): React.JSX.Element {
  const t = useTranslate()
  const hidden = useAppStore((s) => s.activityBarHidden)
  const builtInItems = items.filter((item) => !item.pluginKey)
  const pluginItems = arrangementItems.filter((item) => item.pluginKey)
  const openedFromKeyboard = (): boolean => focusBeforeOpenRef.current === triggerRef.current
  const removeLabel = t('passero.rightSidebar.removeFromTabBar', 'Remove from tab bar')

  const withContextMenu = (item: ActivityBarItem, row: React.ReactElement): React.JSX.Element => (
    <ContextMenu key={item.id}>
      <ContextMenuTrigger asChild>{row}</ContextMenuTrigger>
      <ActivityBarPositionMenu
        currentPosition={activityBarPosition}
        onChangePosition={onChangeActivityBarPosition}
        pluginKey={item.pluginKey}
        itemId={item.id}
        items={arrangementItems}
        isBotPage={isBotPage}
        stripItemIds={stripItemIds}
      />
    </ContextMenu>
  )

  const unpin = (item: ActivityBarItem): void => {
    const shown = arrangementItems.filter((entry) => !entry.pluginKey || !hidden.includes(entry.id))
    const index = shown.findIndex((entry) => entry.id === item.id)
    const neighbour =
      shown.find((entry) => entry.id === 'explorer') ?? shown[index + 1] ?? shown[index - 1]
    if (activeTab === item.id && neighbour) {
      appStoreActions.setRightSidebarTab(neighbour.id)
    }
    appStoreActions.setActivityBarHidden([...hidden, item.id])
  }

  return (
    <DropdownMenuContent
      data-activity-bar-menu=""
      align="end"
      side="bottom"
      sideOffset={6}
      className="min-w-52"
      onCloseAutoFocus={(event) => {
        const before = focusBeforeOpenRef.current
        focusBeforeOpenRef.current = null
        event.preventDefault()
        const active = document.activeElement
        if (
          (!active || active === document.body) &&
          before instanceof HTMLElement &&
          before.isConnected
        ) {
          before.focus({ preventScroll: true })
        }
      }}
    >
      {builtInItems.map((item) => {
        const Icon = item.icon
        const active = item.id === activeTab
        const status = activityItemStatus(item, checksStatus)
        return withContextMenu(
          item,
          <DropdownMenuItem
            onSelect={() => onSelect(item.id, openedFromKeyboard())}
            onKeyDown={openKeyboardContextMenu}
            data-activity-item-id={item.id}
            data-workspace-board-dismiss=""
            data-current={active ? 'true' : undefined}
            aria-current={active ? 'page' : undefined}
            aria-label={activityItemAriaLabel(item, status, t)}
          >
            <Icon size={14} />
            <span>{item.title}</span>
            <StatusDot status={status} />
            {item.shortcut && <DropdownMenuShortcut>{item.shortcut}</DropdownMenuShortcut>}
          </DropdownMenuItem>
        )
      })}
      {builtInItems.length > 0 && pluginItems.length > 0 ? <DropdownMenuSeparator /> : null}
      {pluginItems.length > 0 ? (
        <DropdownMenuLabel>{t('passero.rightSidebar.plugins', 'Plugins')}</DropdownMenuLabel>
      ) : null}
      {pluginItems.map((item) => {
        const Icon = item.icon
        const active = item.id === activeTab
        const pinned = !hidden.includes(item.id)
        return withContextMenu(
          item,
          <div className="flex items-center gap-0.5">
            <DropdownMenuItem
              onSelect={() => {
                if (!pinned) {
                  appStoreActions.setActivityBarHidden(hidden.filter((id) => id !== item.id))
                }
                onSelect(item.id, openedFromKeyboard())
              }}
              onKeyDown={openKeyboardContextMenu}
              data-activity-item-id={item.id}
              data-workspace-board-dismiss=""
              data-activity-plugin-key={item.pluginKey}
              className="min-w-0 flex-1"
              data-current={active ? 'true' : undefined}
              aria-current={active ? 'page' : undefined}
              aria-label={activityItemAriaLabel(item, item.statusIndicator, t)}
            >
              <Icon size={14} />
              <span className="truncate">{item.title}</span>
              <StatusDot status={item.statusIndicator} />
            </DropdownMenuItem>
            {pinned ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuItem
                    onSelect={() => unpin(item)}
                    className="shrink-0"
                    aria-label={`${removeLabel}: ${item.accessibleTitle ?? item.title}`}
                  >
                    <PinOff className="size-3.5" />
                  </DropdownMenuItem>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={6}>
                  {removeLabel}
                </TooltipContent>
              </Tooltip>
            ) : null}
          </div>
        )
      })}
      {canManagePlugins() ? (
        <>
          {builtInItems.length > 0 || pluginItems.length > 0 ? <DropdownMenuSeparator /> : null}
          <DropdownMenuItem onSelect={() => appStoreActions.openPluginsPage()}>
            {t('passero.rightSidebar.managePlugins', 'Manage plugins…')}
          </DropdownMenuItem>
        </>
      ) : null}
    </DropdownMenuContent>
  )
}
