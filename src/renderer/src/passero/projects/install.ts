import { e2eConfig } from '@/app-shell/startup/e2e-config'
import { goHome, installHomeRouteGuard, openWorkerTab } from './navigation'
import { homeActions, useHomeStore } from './store'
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
    const testWindow = window as unknown as Record<string, unknown>
    testWindow.__passeroHome = {
      store: useHomeStore,
      actions: homeActions,
      goHome,
      openWorkerTab,
      loadPrototypeSeed: async (now?: number) =>
        (await import('./prototype-seed')).loadPrototypeSeed(now),
      backend: async () => ({
        ...(await import('./backend/home-setup')),
        ...(await import('./backend/home-projects')),
        ...(await import('./backend/home-state')),
        ...(await import('./backend/lead-launch')),
        ...(await import('./backend/items-feed'))
      })
    }
  }
  return () => {
    disposeFeed()
    disposeSync()
    disposeGuard()
  }
}
