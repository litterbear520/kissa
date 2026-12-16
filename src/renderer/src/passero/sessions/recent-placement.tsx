import { useEffect, useSyncExternalStore } from 'react'
import { useAppStore } from '@/store/index'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { PROJECTS_SECTION_GROUP_KEY } from '../../../../shared/sidebar-list/sections/group-keys'
import {
  isBotWindow,
  isProjectWindow,
  isSingleWorkspaceWindow
} from '@/lib/workspace/ownership/window-ownership-client'
import { RecentSessions } from './RecentSessions'

// Recent closes the repo list's scroll, as the design has it; while no list shows (its section
// folded, or no repos) the sidebar keeps it under its sections instead.
let listsShowingRecent = 0
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const changed = (by: number) => {
  listsShowingRecent += by
  for (const listener of listeners) {
    listener()
  }
}

/** The main window's sidebar shows Recent; the agents inbox and single-set windows do not. */
export function useShowsRecent(): boolean {
  const agentsInbox = useAppStore((s) => s.sidebarBody === 'agents')
  return !agentsInbox && !(isProjectWindow() || isBotWindow() || isSingleWorkspaceWindow())
}

export function useRecentInList(): boolean {
  return useSyncExternalStore(subscribe, () => listsShowingRecent > 0)
}

/** Recent at the end of the repo list's scroll. */
export function RecentInList(): React.JSX.Element | null {
  const folded = useAppStoreKey('collapsedGroups', (groups) =>
    groups.has(PROJECTS_SECTION_GROUP_KEY)
  )
  const shows = useShowsRecent() && !folded
  useEffect(() => {
    if (!shows) {
      return
    }
    changed(1)
    return () => changed(-1)
  }, [shows])
  return shows ? <RecentSessions /> : null
}
