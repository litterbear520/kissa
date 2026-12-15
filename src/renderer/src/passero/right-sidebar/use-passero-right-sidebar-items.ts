import { useLayoutEffect, useMemo } from 'react'
import { FileDiff, Users } from 'lucide-react'
import type { ActivityBarItem } from '@/components/right-sidebar/activity-bar/activity-bar-buttons'
import { selectRightSidebarOwnerWorktreeId } from '@/lib/workspace/creation/worktree-creation-surface'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import type { AppState } from '@/store/types'
import type { GitStatusEntry } from '../../../../shared/git/status/git-status-types'
import { FolderClosedIcon } from '../sidebar/ProjectFolderIcon'
import { readSeenPluginTabs, reconcilePluginTabPins, writeSeenPluginTabs } from './plugin-tab-pins'

const ICONS: Partial<Record<ActivityBarItem['id'], ActivityBarItem['icon']>> = {
  'source-control': FileDiff,
  explorer: FolderClosedIcon,
  'bot-activity': Users
}

const changedFileCounts = new WeakMap<readonly GitStatusEntry[], number>()

// A number, so a status poll that returns the same files does not re-render the sidebar.
function selectChangedFileCount(state: AppState): number {
  const worktreeId = selectRightSidebarOwnerWorktreeId(state)
  const entries = worktreeId ? state.gitStatusByWorktree[worktreeId] : undefined
  if (!entries) {
    return 0
  }
  let count = changedFileCounts.get(entries)
  if (count === undefined) {
    count = new Set(entries.map((entry) => entry.path)).size
    changedFileCounts.set(entries, count)
  }
  return count
}

function withSourceControlBeforeExplorer(items: ActivityBarItem[]): ActivityBarItem[] {
  const sourceControl = items.find((item) => item.id === 'source-control')
  if (!sourceControl || !items.some((item) => item.id === 'explorer')) {
    return items
  }
  const rest = items.filter((item) => item !== sourceControl)
  rest.splice(
    rest.findIndex((item) => item.id === 'explorer'),
    0,
    sourceControl
  )
  return rest
}

function presentItem(item: ActivityBarItem, changedFiles: number, t: Translate): ActivityBarItem {
  // Labeled tabs (a group's Home) keep their own icon.
  const icon = item.labeledTab ? undefined : ICONS[item.id]
  const presented = icon ? { ...item, icon } : item
  if (item.id !== 'source-control' || changedFiles === 0) {
    return presented
  }
  return {
    ...presented,
    count: changedFiles,
    countLabel: t('passero.rightSidebar.changedFiles', '{{count}} changed files', {
      count: changedFiles,
      defaultValue_one: '{{count}} changed file'
    })
  }
}

function usePluginTabPins(items: ActivityBarItem[]): void {
  const ready = useAppStore((s) => s.persistedUIReady)
  const pluginIds = items
    .filter((item) => item.pluginKey)
    .map((item) => item.id)
    .join('\n')
  // Before paint, so a new plugin tab never flashes into the strip.
  useLayoutEffect(() => {
    if (!ready || !pluginIds) {
      return
    }
    const next = reconcilePluginTabPins({
      pluginIds: pluginIds.split('\n'),
      seen: readSeenPluginTabs(),
      hidden: useAppStore.getState().activityBarHidden
    })
    if (next) {
      writeSeenPluginTabs(next.seen)
      appStoreActions.setActivityBarHidden(next.hidden)
    }
  }, [ready, pluginIds])
}

export function usePasseroRightSidebarItems(
  items: ActivityBarItem[],
  isBotPage: boolean
): ActivityBarItem[] {
  const t = useTranslate()
  const changedFiles = useAppStore(selectChangedFileCount)
  usePluginTabPins(items)
  return useMemo(
    () =>
      isBotPage
        ? items
        : withSourceControlBeforeExplorer(items).map((item) => presentItem(item, changedFiles, t)),
    [items, isBotPage, changedFiles, t]
  )
}
