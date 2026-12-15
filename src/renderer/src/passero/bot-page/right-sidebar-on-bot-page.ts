import { useAppStore } from '@/store'
import { selectRightSidebarOwnerWorktreeId } from '@/lib/workspace/creation/worktree-creation-surface'
import { usePluginPanels } from '@/store/plugins/catalog/plugin-contribution-catalog'
import { useBotForWorkspace, useBotGroupForWorkspace } from '@/components/bots/bot-workspace'

/** Passero: a bot page's own tabs are on the page, so entering it never opens the right sidebar for them. */
class EveryBotPanelClosed extends Set<string> {
  override has(): boolean {
    return true
  }
}

export const BOT_PANELS_START_CLOSED: ReadonlySet<string> = new EveryBotPanelClosed()

export function useRightSidebarHasTabs(): boolean {
  const ownerId = useAppStore(selectRightSidebarOwnerWorktreeId)
  const bot = useBotForWorkspace(ownerId)
  const group = useBotGroupForWorkspace(ownerId)
  const pluginSystemEnabled = useAppStore((s) => s.settings?.pluginSystemEnabled === true)
  const hasPluginTabs = usePluginPanels().length > 0 && pluginSystemEnabled
  if (group) {
    return false
  }
  return bot === null || hasPluginTabs
}
