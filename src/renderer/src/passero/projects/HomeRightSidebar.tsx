import type React from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { HomePanel } from './panel/HomePanel'
import { usePageTabs } from './HomeTabStrip'

/** True while the active workspace is one a Router or Project page owns. */
export function useHomePanelShown(): boolean {
  const { owner, tabs } = usePageTabs()
  const active = useAppStoreKey('activeWorktreeId')
  return owner !== null && tabs.some((t) => t.ref?.worktreeId === active)
}

/** Passero: on a Router or Project page the right sidebar is the page's panel (事项, 聊天, 连接器, 文件). */
export function HomeRightSidebar({
  trailing
}: {
  trailing: React.ReactNode
}): React.JSX.Element | null {
  const shown = useHomePanelShown()
  if (!shown) {
    return null
  }
  return (
    <div className="absolute inset-0 z-20 flex min-h-0 flex-col bg-sidebar">
      <HomePanel trailing={trailing} />
    </div>
  )
}
