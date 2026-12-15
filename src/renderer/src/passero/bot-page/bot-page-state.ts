import { create } from 'zustand'
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import { readBots, readBotsEnabled } from '@/lib/bot-catalog'
import { readBotGroups } from '@/lib/bot-group-catalog-snapshot'
import { selectRightSidebarOwnerWorktreeId } from '@/lib/workspace/creation/worktree-creation-surface'
import { endSharedBotPendingOpen } from '@/lib/shared-bot-pending-open'
import { findBotByWorkspace } from '@/components/bots/bot-workspace'
import { botOfHomeWorkspace } from '../../../../shared/bots/bot-homes'
import { physicalWorkspaceOf } from '../../../../shared/workspace/identity/person-workspace-key'
import type { ActiveRightSidebarTab } from '../../../../shared/ui-chrome/ui-chrome-types'
import { botPageRouteStep, type BotPageKind, type BotPageTab } from './bot-page-route'

export type { BotPageTab } from './bot-page-route'

/** On the bot or group page whose home workspace is `home`, `tab` shows in place of its chat, opened over chat tab `chatTabId`. Per window, not persisted. */
type BotPageState = { home: string | null; tab: BotPageTab | null; chatTabId: string | null }

export const useBotPageStore = create<BotPageState>()(() => ({
  home: null,
  tab: null,
  chatTabId: null
}))

export function showBotPageTab(home: string, tab: BotPageTab | null): void {
  const state = useBotPageStore.getState()
  if (state.home === home && state.tab === tab) {
    return
  }
  // Another panel now: a remembered shared-agent click no longer holds the one it waited on.
  endSharedBotPendingOpen()
  useBotPageStore.setState({ home, tab, chatTabId: activeTabIdOf(useAppStore.getState(), home) })
}

export function closeBotPageTab(): void {
  if (useBotPageStore.getState().tab !== null) {
    useBotPageStore.setState({ tab: null })
  }
}

function botPageKind(workspaceId: string | null): BotPageKind {
  if (!workspaceId || !readBotsEnabled()) {
    return null
  }
  if (findBotByWorkspace(readBots(), workspaceId)) {
    return 'bot'
  }
  return botOfHomeWorkspace(readBotGroups(), physicalWorkspaceOf(workspaceId)) ? 'group' : null
}

function activeTabIdOf(state: AppState, worktreeId: string): string | null {
  const groupId = state.activeGroupIdByWorktree[worktreeId]
  const group = state.groupsByWorktree[worktreeId]?.find((entry) => entry.id === groupId)
  return group?.activeTabId ?? null
}

function installRouteToBotPage(): () => void {
  let openBeforeRoute: boolean | null = null
  let routeCount = 0
  let writingBack = false
  return useAppStore.subscribeKeys(
    ['rightSidebarOpen', 'rightSidebarTab', 'rightSidebarRouteRequestId'],
    (next, prev) => {
      if (writingBack) {
        return
      }
      const home = selectRightSidebarOwnerWorktreeId(next)
      const step = botPageRouteStep(prev, next, botPageKind(home), openBeforeRoute)
      if (!step) {
        return
      }
      openBeforeRoute = step.openBeforeRoute
      if (openBeforeRoute !== null) {
        // Only the open a caller sends in the same task as its route belongs to it.
        const route = ++routeCount
        queueMicrotask(() => {
          if (route === routeCount) {
            openBeforeRoute = null
          }
        })
      }
      if (step.select && home) {
        showBotPageTab(home, step.select)
      }
      if (step.tab !== null || step.open !== null) {
        writingBack = true
        try {
          useAppStore.setState({
            ...(step.tab !== null && { rightSidebarTab: step.tab }),
            ...(step.open !== null && { rightSidebarOpen: step.open })
          })
        } finally {
          writingBack = false
        }
      }
    }
  )
}

/** Opening any tab of the page (a chat from Chats, a file from Files) goes back to the chat. */
function installCloseOnTabActivation(): () => void {
  return useAppStore.subscribe((state) => {
    const { home, tab, chatTabId } = useBotPageStore.getState()
    if (home !== null && tab !== null && activeTabIdOf(state, home) !== chatTabId) {
      closeBotPageTab()
    }
  })
}

/** Routes to a bot page's tabs (from callers written for the right sidebar) show them on the page instead. */
export function installBotPageRouting(): () => void {
  const disposeRoute = installRouteToBotPage()
  const disposeClose = installCloseOnTabActivation()
  return () => {
    disposeRoute()
    disposeClose()
  }
}

export function useShownBotPageTab(): BotPageTab | null {
  const ownerId = useAppStore(selectRightSidebarOwnerWorktreeId)
  return useBotPageStore((s) => (s.home !== null && s.home === ownerId ? s.tab : null))
}

/** The file explorer also shows on a bot page's Files tab, where the right sidebar may be closed. */
export function useExplorerPanelOpen(): boolean {
  const filesShown = useShownBotPageTab() === 'explorer'
  return useAppStore((s) => s.rightSidebarOpen) || filesShown
}

export function useExplorerPanelTab(): ActiveRightSidebarTab {
  const filesShown = useShownBotPageTab() === 'explorer'
  const tab = useAppStore((s) => s.rightSidebarTab)
  return filesShown ? 'explorer' : tab
}
