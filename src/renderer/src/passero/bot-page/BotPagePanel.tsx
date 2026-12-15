import React, { Suspense, useEffect, useRef } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { BotChatsSkeleton } from '@/components/bots/BotChatsSkeleton'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { closeBotPageTab, type BotPageTab } from './bot-page-state'

function isEditableTarget(target: HTMLElement): boolean {
  return target.isContentEditable || target.matches('input, textarea, select')
}

const PANELS: Record<BotPageTab, React.ComponentType> = {
  'bot-activity': lazy(() => import('@/components/bots/BotActivityPanel')),
  'bot-chats': lazy(() => import('@/components/bots/BotChatsPanel')),
  'bot-people': lazy(() => import('@/components/bots/people/BotPeoplePanel')),
  'bot-connectors': lazy(() => import('@/components/bots/BotConnectorsPanel')),
  explorer: lazy(() => import('@/components/right-sidebar/file-explorer/panel/FileExplorer'))
}

export function BotPagePanel({
  tab,
  top,
  rowRef
}: {
  tab: BotPageTab
  top: number
  rowRef: React.RefObject<HTMLDivElement | null>
}): React.JSX.Element {
  const layerRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const layer = layerRef.current
    const focused = document.activeElement
    if (layer && !(focused && (layer.contains(focused) || rowRef.current?.contains(focused)))) {
      layer.focus({ preventScroll: true })
    }
  }, [tab, rowRef])
  const Panel = PANELS[tab]
  return (
    <div
      ref={layerRef}
      tabIndex={-1}
      data-passero-bot-panel={tab}
      className="absolute inset-x-0 bottom-0 z-20 flex min-h-0 flex-col bg-chat-pane outline-none"
      style={{ top }}
      onKeyDown={(event) => {
        // Dialogs and menus are portaled outside the layer, so their Escape stays theirs.
        if (
          event.key !== 'Escape' ||
          event.defaultPrevented ||
          isImeOwnedKeyboardEvent(event) ||
          (event.target instanceof HTMLElement && isEditableTarget(event.target)) ||
          !(event.target instanceof Node && event.currentTarget.contains(event.target))
        ) {
          return
        }
        event.preventDefault()
        closeBotPageTab()
      }}
    >
      <div className="mx-auto flex min-h-0 w-full max-w-[900px] flex-1 flex-col overflow-hidden px-8">
        <Suspense fallback={tab === 'bot-chats' ? <BotChatsSkeleton toolbar /> : null}>
          <Panel />
        </Suspense>
      </div>
    </div>
  )
}
