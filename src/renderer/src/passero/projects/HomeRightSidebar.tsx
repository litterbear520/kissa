import { useAppStoreKey } from '@/store/use-app-store-keys'
import { usePageTabs } from './HomeTabStrip'

/** True while the active workspace is one a Router or Project page owns; the right sidebar then shows the
 *  page's panel in its Details slot (src/renderer/src/passero/details/right-sidebar-details-slot.tsx). */
export function useHomePanelShown(): boolean {
  const { owner, tabs } = usePageTabs()
  const active = useAppStoreKey('activeWorktreeId')
  return owner !== null && tabs.some((t) => t.ref?.worktreeId === active)
}
