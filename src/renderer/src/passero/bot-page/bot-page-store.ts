import { create } from 'zustand'
import type { BotPageTab } from './bot-page-route'

type BotPageState = {
  home: string | null
  tab: BotPageTab | null
  coveredGroupId: string | null
  coveredTabId: string | null
}

export const useBotPageStore = create<BotPageState>()(() => ({
  home: null,
  tab: null,
  coveredGroupId: null,
  coveredTabId: null
}))

export function closeBotPageTab(): void {
  if (useBotPageStore.getState().tab !== null) {
    useBotPageStore.setState({ tab: null })
  }
}

/** Passero: the bot page's open panel hides the chat under it, so that chat is not on screen. */
export function isTabGroupCoveredByBotPage(worktreeId: string, groupId: string): boolean {
  const { home, tab, coveredGroupId } = useBotPageStore.getState()
  return tab !== null && home === worktreeId && coveredGroupId === groupId
}

/** Passero: asking for the composer of the chat under the open panel goes back to that chat. */
export function closeBotPageTabOverChat(tabId: string): void {
  const { tab, coveredTabId } = useBotPageStore.getState()
  if (tab !== null && coveredTabId === tabId) {
    closeBotPageTab()
  }
}
