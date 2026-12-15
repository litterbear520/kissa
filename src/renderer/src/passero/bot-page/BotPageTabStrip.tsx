import React, { useRef } from 'react'
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, horizontalListSortingStrategy, useSortable } from '@dnd-kit/sortable'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { useShallow } from '@/store/shallow'
import { appStoreActions } from '@/store/actions'
import {
  openKeyboardContextMenu,
  type ActivityBarItem
} from '@/components/right-sidebar/activity-bar/activity-bar-buttons'
import { activityItemAriaLabel } from '@/components/right-sidebar/activity-bar/activity-bar-item-names'
import { activityBarDragAnnouncements } from '@/components/right-sidebar/activity-bar/activity-bar-drag-announcements'
import { arrangeBotPageTabs, moveBotPageTab } from './bot-page-tab-order'

export function BotPageTabStrip({
  items,
  tab,
  onChoose
}: {
  items: ActivityBarItem[]
  tab: string | null
  onChoose: (value: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const { order, botOrder, hidden } = useAppStore(
    useShallow((s) => ({
      order: s.activityBarOrder,
      botOrder: s.activityBarBotOrder,
      hidden: s.activityBarHidden
    }))
  )
  const ids = arrangeBotPageTabs(
    items.map((item) => item.id),
    botOrder
  )
  const ordered = ids.flatMap((id) => items.find((item) => item.id === id) ?? [])
  const dragging = useRef(false)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  const move = (fromId: string, toId: string | undefined): void => {
    const next = toId ? moveBotPageTab(botOrder, ids, fromId, toId) : null
    if (next) {
      appStoreActions.setActivityBarBotOrder(next)
    }
  }
  const reset = (): void => {
    appStoreActions.setActivityBarOrder([])
    appStoreActions.setActivityBarBotOrder([])
    appStoreActions.setActivityBarHidden([])
  }
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[(args) => ({ ...args.transform, y: 0 })]}
      accessibility={{ announcements: activityBarDragAnnouncements(ordered, t) }}
      onDragStart={() => {
        dragging.current = true
      }}
      onDragCancel={() => {
        dragging.current = false
      }}
      onDragEnd={({ active, over }) => {
        dragging.current = false
        if (over && active.id !== over.id) {
          move(String(active.id), String(over.id))
        }
      }}
    >
      <SortableContext items={ids} strategy={horizontalListSortingStrategy}>
        <ToggleGroup
          type="single"
          variant="underline"
          value={tab ?? ''}
          onValueChange={onChoose}
          onKeyDown={(event) => {
            // Escape mid-drag only cancels the drag; the row would also close the open panel.
            if (event.key === 'Escape' && dragging.current) {
              event.preventDefault()
            }
          }}
        >
          {ordered.map((item, index) => (
            <SortableBotPageTab key={item.id} item={item} selected={tab === item.id}>
              <ContextMenuContent data-passero-bot-tab-menu="">
                <ContextMenuItem
                  disabled={index === 0}
                  onSelect={() => move(item.id, ids[index - 1])}
                >
                  {t('activityBar.moveLeft', 'Move left')}
                </ContextMenuItem>
                <ContextMenuItem
                  disabled={index === ids.length - 1}
                  onSelect={() => move(item.id, ids[index + 1])}
                >
                  {t('activityBar.moveRight', 'Move right')}
                </ContextMenuItem>
                <ContextMenuSeparator />
                <ContextMenuItem
                  disabled={order.length === 0 && botOrder.length === 0 && hidden.length === 0}
                  onSelect={reset}
                >
                  {t('activityBar.reset', 'Reset tab order')}
                </ContextMenuItem>
              </ContextMenuContent>
            </SortableBotPageTab>
          ))}
        </ToggleGroup>
      </SortableContext>
    </DndContext>
  )
}

function SortableBotPageTab({
  item,
  selected,
  children
}: {
  item: ActivityBarItem
  selected: boolean
  children: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const { setNodeRef, setActivatorNodeRef, listeners, transform, transition } = useSortable({
    id: item.id
  })
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <ToggleGroupItem
          {...listeners}
          ref={(node) => {
            setNodeRef(node)
            setActivatorNodeRef(node)
          }}
          style={{
            transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
            transition
          }}
          onKeyDown={openKeyboardContextMenu}
          value={item.id}
          // The trigger's open/closed data-state would otherwise replace the toggle's on/off.
          data-state={selected ? 'on' : 'off'}
          data-passero-bot-tab={item.id}
          aria-label={item.count ? activityItemAriaLabel(item, null, t) : undefined}
        >
          {item.title}
          {item.count ? (
            <span
              aria-hidden="true"
              className="flex h-4 min-w-4 items-center justify-center rounded-full bg-foreground px-1 text-3xs font-semibold leading-none text-background tabular-nums"
            >
              {item.count}
            </span>
          ) : null}
        </ToggleGroupItem>
      </ContextMenuTrigger>
      {children}
    </ContextMenu>
  )
}
