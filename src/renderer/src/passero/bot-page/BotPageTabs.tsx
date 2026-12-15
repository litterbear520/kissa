import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { selectRightSidebarOwnerWorktreeId } from '@/lib/workspace/creation/worktree-creation-surface'
import { useBotForWorkspace, useBotGroupForWorkspace } from '@/components/bots/bot-workspace'
import {
  botConnectorRowKey,
  openBotConnectorPage,
  readBotConnectorPage
} from '@/components/bots/bot-connector-page'
import { useRightSidebarActivityItems } from '@/components/right-sidebar/activity-bar/use-right-sidebar-activity-items'
import { activityItemAriaLabel } from '@/components/right-sidebar/activity-bar/activity-bar-item-names'
import type { TabGroupEdgeTouch } from '@/components/tab-group/panel/tab-group-frame'
import type { Bot } from '../../../../shared/bot-types'
import { BOT_PAGE_TABS, isBotPageTab } from './bot-page-route'
import {
  closeBotPageTab,
  coverBotPageGroup,
  showBotPageTab,
  useShownBotPageTab
} from './bot-page-state'
import { BotPagePanel } from './BotPagePanel'
import './bot-page.css'

export function BotPageTabs({
  worktreeId,
  groupId,
  visible,
  edges
}: {
  worktreeId: string
  groupId: string
  visible: boolean
  edges: TabGroupEdgeTouch
}): React.JSX.Element | null {
  const shown = visible && edges.top && edges.right
  const bot = useBotForWorkspace(shown ? worktreeId : null)
  const group = useBotGroupForWorkspace(shown ? worktreeId : null)
  return bot || group ? <BotPageTabRow bot={bot} groupId={groupId} /> : null
}

function coversCenterOf(panel: Element, target: Element): boolean {
  const cover = panel.getBoundingClientRect()
  const box = target.getBoundingClientRect()
  const x = box.left + box.width / 2
  const y = box.top + box.height / 2
  return x >= cover.left && x <= cover.right && y >= cover.top && y <= cover.bottom
}

function connectorPageShown(bot: Bot): boolean {
  return readBotConnectorPage()?.startsWith(botConnectorRowKey(bot, '')) === true
}

function BotPageTabRow({ bot, groupId }: { bot: Bot | null; groupId: string }): React.JSX.Element {
  const t = useTranslate()
  const { visibleItems } = useRightSidebarActivityItems({ rightSidebarOpen: true })
  const items = BOT_PAGE_TABS.flatMap((id) => visibleItems.find((item) => item.id === id) ?? [])
  const home = useAppStore(selectRightSidebarOwnerWorktreeId)
  const selected = useShownBotPageTab()
  const tab = selected && items.some((item) => item.id === selected) ? selected : null
  const rowRef = useRef<HTMLDivElement>(null)
  const [top, setTop] = useState(0)
  useLayoutEffect(() => {
    const row = rowRef.current
    const frame = row?.parentElement
    if (!row || !frame) {
      return
    }
    const measure = (): void => setTop(row.offsetTop + row.offsetHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(frame)
    observer.observe(row)
    const children = new MutationObserver(measure)
    children.observe(frame, { childList: true })
    return () => {
      observer.disconnect()
      children.disconnect()
    }
  }, [])
  useEffect(() => {
    const frame = rowRef.current?.parentElement
    if (!tab || !frame) {
      return
    }
    const onClick = (event: MouseEvent): void => {
      if (event.target instanceof Element && event.target.closest('[data-tab-id]')) {
        closeBotPageTab()
      }
    }
    const onFocusIn = (event: FocusEvent): void => {
      const panel = frame.querySelector('[data-passero-bot-panel]')
      if (
        panel &&
        event.target instanceof Element &&
        !panel.contains(event.target) &&
        !rowRef.current?.contains(event.target) &&
        coversCenterOf(panel, event.target)
      ) {
        closeBotPageTab()
      }
    }
    frame.addEventListener('click', onClick, true)
    document.addEventListener('focusin', onFocusIn)
    return () => {
      frame.removeEventListener('click', onClick, true)
      document.removeEventListener('focusin', onFocusIn)
    }
  }, [tab])
  useEffect(() => (tab ? coverBotPageGroup(groupId) : undefined), [tab, groupId])
  const choose = (value: string): void => {
    if (home === null) {
      return
    }
    if (value === 'explorer') {
      appStoreActions.showRightSidebarFiles()
      return
    }
    if (isBotPageTab(value)) {
      showBotPageTab(home, value)
    } else if (tab === 'bot-connectors' && bot && connectorPageShown(bot)) {
      openBotConnectorPage(null)
    } else if (value === '') {
      showBotPageTab(home, null)
    }
  }
  return (
    <>
      <div
        ref={rowRef}
        data-passero-bot-page-tabs=""
        className="flex h-9 shrink-0 bg-chat-pane"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && tab && !event.defaultPrevented) {
            event.preventDefault()
            closeBotPageTab()
          }
        }}
      >
        <div className="mx-auto flex w-full max-w-[900px] overflow-x-auto px-8 scrollbar-none">
          <ToggleGroup type="single" variant="underline" value={tab ?? ''} onValueChange={choose}>
            {items.map((item) => (
              <ToggleGroupItem
                key={item.id}
                value={item.id}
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
            ))}
          </ToggleGroup>
        </div>
      </div>
      {tab ? <BotPagePanel tab={tab} top={top} rowRef={rowRef} /> : null}
    </>
  )
}
