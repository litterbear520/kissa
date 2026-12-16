import { useAppStoreKey } from '@/store/use-app-store-keys'
import { usePageTabs } from './HomeTabStrip'

export function useHomePanelShown(): boolean {
  const { owner, tabs } = usePageTabs()
  const active = useAppStoreKey('activeWorktreeId')
  return owner !== null && tabs.some((t) => t.ref?.worktreeId === active)
}
