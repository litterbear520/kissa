import type { ReactNode } from 'react'
import { useAppStore } from '@/store/index'
import { SidebarContentViewport as UpstreamSidebarContentViewport } from '@/components/sidebar/SidebarContentViewport'
import {
  isBotWindow,
  isProjectWindow,
  isSingleWorkspaceWindow
} from '@/lib/workspace/ownership/window-ownership-client'
import { RecentSessions } from './RecentSessions'

export function SidebarContentViewport({ children }: { children: ReactNode }): React.JSX.Element {
  const agentsInbox = useAppStore((s) => s.sidebarBody === 'agents')
  const setWindow = isProjectWindow() || isBotWindow() || isSingleWorkspaceWindow()
  return (
    <UpstreamSidebarContentViewport>
      {children}
      {agentsInbox || setWindow ? null : <RecentSessions />}
    </UpstreamSidebarContentViewport>
  )
}
