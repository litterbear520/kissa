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
        const route = ++routeCount
        queueMicrotask(() => {
          if (route === routeCount) {
            openBeforeRoute = null
          }
        })
      }
      if (step.showOnPage && home) {
        showBotPageTab(home, step.showOnPage)
      }
      if (step.restoreTab !== null || step.restoreOpen !== null) {
        writingBack = true
        try {
          useAppStore.setState({
            ...(step.restoreTab !== null && { rightSidebarTab: step.restoreTab }),
            ...(step.restoreOpen !== null && { rightSidebarOpen: step.restoreOpen })
          })
        } finally {
          writingBack = false
        }
      }
    }
  )
}

function installCloseOnTabActivation(): () => void {
  return useAppStore.subscribe((state) => {
    const { home, tab, chatTabId } = useBotPageStore.getState()
    if (home !== null && tab !== null && activeTabIdOf(state, home) !== chatTabId) {
      closeBotPageTab()
    }
  })
}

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

export function useExplorerPanelOpen(): boolean {
  const filesShown = useShownBotPageTab() === 'explorer'
  return useAppStore((s) => s.rightSidebarOpen) || filesShown
}

export function useExplorerPanelTab(): ActiveRightSidebarTab {
  const filesShown = useShownBotPageTab() === 'explorer'
  const tab = useAppStore((s) => s.rightSidebarTab)
  return filesShown ? 'explorer' : tab
}
