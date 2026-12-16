import { e2eConfig } from '@/app-shell/startup/e2e-config'
import { goHome, installHomeRouteGuard, openWorkerTab } from './navigation'
import { homeActions, useHomeStore } from './store'
import { openHomeSettings, openNewProjectDialog } from './dialog-requests'

export function installHome(): () => void {
  const disposeGuard = installHomeRouteGuard()
  // The UI check fills the page with the prototype's data and points the Router and Leads at seeded tabs.
  if (e2eConfig.exposeStore && typeof window !== 'undefined') {
    const testWindow = window as unknown as Record<string, unknown>
    testWindow.__passeroHome = {
      store: useHomeStore,
      actions: homeActions,
      goHome,
      openWorkerTab,
      openNewProjectDialog,
      openHomeSettings,
      loadPrototypeSeed: async (now?: number) =>
        (await import('./fixtures/prototype-seed')).loadPrototypeSeed(now)
    }
  }
  return disposeGuard
}
