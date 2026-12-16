import type { ReactNode } from 'react'
import { SidebarContentViewport as UpstreamSidebarContentViewport } from '@/components/sidebar/SidebarContentViewport'
import { RecentSessions } from './RecentSessions'
import { useRecentInList, useShowsRecent } from './recent-placement'

export function SidebarContentViewport({ children }: { children: ReactNode }): React.JSX.Element {
  const shows = useShowsRecent()
  const inList = useRecentInList()
  const pinned = shows && !inList
  return (
    <UpstreamSidebarContentViewport>
      {children}
      {pinned ? <RecentSessions /> : null}
    </UpstreamSidebarContentViewport>
  )
}
