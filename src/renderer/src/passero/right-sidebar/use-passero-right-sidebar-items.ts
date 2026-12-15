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
import { readSeenPluginTabs, hideUnseenPluginTabs, writeSeenPluginTabs } from './plugin-tab-pins'
import { DETAILS_SECTION_FOR_TAB } from '../details/details-route'
import { isBotPageTab } from '../bot-page/bot-page-route'

const ICONS: Partial<Record<ActivityBarItem['id'], ActivityBarItem['icon']>> = {
  'source-control': FileDiff,
  explorer: FolderClosedIcon,
  'bot-activity': Users
}

const changedFileCounts = new WeakMap<readonly GitStatusEntry[], number>()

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
  const icon = item.labeledTab ? undefined : ICONS[item.id]
  const presented = icon ? { ...item, icon } : item
  if (item.id !== 'source-control' || changedFiles === 0) {
    return presented
  }
  return {
    ...presented,
    count: changedFiles,
    countWhileOpen: true,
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
  useLayoutEffect(() => {
    if (!ready || !pluginIds) {
      return
    }
    const next = hideUnseenPluginTabs({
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
        ? items.filter((item) => !isBotPageTab(item.id))
        : withSourceControlBeforeExplorer(items)
            .filter((item) => !DETAILS_SECTION_FOR_TAB[item.id])
            .map((item) => presentItem(item, changedFiles, t)),
    [items, isBotPage, changedFiles, t]
  )
}
