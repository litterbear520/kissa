import { useAppStore } from '@/store'
import { selectRightSidebarOwnerWorktreeId } from '@/lib/workspace/creation/worktree-creation-surface'
import { usePluginPanels } from '@/store/plugins/catalog/plugin-contribution-catalog'
import { useBotForWorkspace, useBotGroupForWorkspace } from '@/components/bots/bot-workspace'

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
