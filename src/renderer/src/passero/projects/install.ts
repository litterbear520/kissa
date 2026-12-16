import { e2eConfig } from '@/app-shell/startup/e2e-config'
import {
  closePageTab,
  goHome,
  installHomeRouteGuard,
  openWorkerTab,
  showPageTab
} from './navigation'
import { homeActions, useHomeStore } from './store'
import { openHomeSettings, openNewProjectDialog } from './dialog-requests'
import { setProjectTree } from '../sidebar/sidebar-prefs'
import { loadHome } from './backend/home-setup'
import { installHomeSync } from './backend/home-projects'
import { installItemsFeed } from './backend/items-feed'

export function installHome(): () => void {
  const disposeGuard = installHomeRouteGuard()
  const disposeSync = installHomeSync()
  const disposeFeed = installItemsFeed()
  void loadHome().catch((error: unknown) => console.warn('[passero] Home repo not read:', error))
  // The UI check fills the page with the prototype's data and points the Router and Leads at seeded tabs.
  if (e2eConfig.exposeStore && typeof window !== 'undefined') {
    Object.assign(window, {
      __passeroHome: {
        store: useHomeStore,
        actions: homeActions,
        goHome,
        openWorkerTab,
        showPageTab,
        closePageTab,
        openNewProjectDialog,
        openHomeSettings,
        setProjectTree,
        loadPrototypeSeed: async (now?: number) =>
          (await import('./fixtures/prototype-seed')).loadPrototypeSeed(now),
        backend: async () => ({
          ...(await import('./backend/home-setup')),
          ...(await import('./backend/home-projects')),
          ...(await import('./backend/home-state')),
          ...(await import('./backend/lead-launch')),
          ...(await import('./backend/items-feed'))
        })
      }
    })
  }
  return () => {
    disposeFeed()
    disposeSync()
    disposeGuard()
  }
}
