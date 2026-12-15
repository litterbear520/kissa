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

type BotPageState = {
  home: string | null
  tab: BotPageTab | null
  shownOverTabs: string | null
  coveredGroupId: string | null
}

export const useBotPageStore = create<BotPageState>()(() => ({
  home: null,
  tab: null,
  shownOverTabs: null,
  coveredGroupId: null
}))

export function showBotPageTab(home: string, tab: BotPageTab | null): void {
  const state = useBotPageStore.getState()
  if (state.home === home && state.tab === tab) {
    return
  }
  endSharedBotPendingOpen()
  useBotPageStore.setState({ home, tab, shownOverTabs: activeTabsOf(useAppStore.getState(), home) })
}

export function closeBotPageTab(): void {
  if (useBotPageStore.getState().tab !== null) {
    useBotPageStore.setState({ tab: null })
  }
}

export function coverBotPageGroup(groupId: string): () => void {
  useBotPageStore.setState({ coveredGroupId: groupId })
  return () => {
    if (useBotPageStore.getState().coveredGroupId === groupId) {
      useBotPageStore.setState({ coveredGroupId: null })
    }
  }
}

/** Passero: the bot page's open panel hides the chat under it, so that chat is not on screen. */
export function isTabGroupCoveredByBotPage(worktreeId: string, groupId: string): boolean {
  const { home, tab, coveredGroupId } = useBotPageStore.getState()
  return tab !== null && home === worktreeId && coveredGroupId === groupId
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

function activeTabsOf(state: AppState, worktreeId: string): string {
  return (state.groupsByWorktree[worktreeId] ?? []).map((group) => group.activeTabId).join('\n')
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
    const { home, tab, shownOverTabs } = useBotPageStore.getState()
    if (home !== null && tab !== null && activeTabsOf(state, home) !== shownOverTabs) {
      closeBotPageTab()
    }
  })
}

function installCloseRightSidebarOnEnteringBotPage(): () => void {
  let lastOwner = selectRightSidebarOwnerWorktreeId(useAppStore.getState())
  return useAppStore.subscribe((state) => {
    const owner = selectRightSidebarOwnerWorktreeId(state)
    if (owner === lastOwner) {
      return
    }
    lastOwner = owner
    if (state.rightSidebarOpen && botPageKind(owner) !== null) {
      useAppStore.setState({ rightSidebarOpen: false })
    }
  })
}

export function installBotPageRouting(): () => void {
  const disposers = [
    installRouteToBotPage(),
    installCloseOnTabActivation(),
    installCloseRightSidebarOnEnteringBotPage()
  ]
  return () => disposers.forEach((dispose) => dispose())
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
