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

export function installHome(): () => void {
  const disposeGuard = installHomeRouteGuard()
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
          (await import('./fixtures/prototype-seed')).loadPrototypeSeed(now)
      }
    })
  }
  return disposeGuard
}
