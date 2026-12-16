import { useEffect, useSyncExternalStore } from 'react'
import { useAppStore } from '@/store/index'
import {
  isBotWindow,
  isProjectWindow,
  isSingleWorkspaceWindow
} from '@/lib/workspace/ownership/window-ownership-client'
import { RecentSessions } from './RecentSessions'

// Recent closes the repo list's scroll, as the design has it; while no list is mounted (its section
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
  const shows = useShowsRecent()
  useEffect(() => {
    if (!shows) {
      return
    }
    changed(1)
    return () => changed(-1)
  }, [shows])
  return shows ? <RecentSessions /> : null
}
