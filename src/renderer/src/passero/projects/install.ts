import { e2eConfig } from '@/app-shell/startup/e2e-config'
import { installHomeRouteGuard } from './navigation'
import { homeActions, useHomeStore } from './store'

export function installHome(): () => void {
  const disposeGuard = installHomeRouteGuard()
  // The UI check fills the page with the prototype's data and points the Router and Leads at seeded tabs.
  if (e2eConfig.exposeStore && typeof window !== 'undefined') {
    const testWindow = window as unknown as Record<string, unknown>
    testWindow.__passeroHome = {
      store: useHomeStore,
      actions: homeActions,
      loadPrototypeSeed: async (now?: number) =>
        (await import('./prototype-seed')).loadPrototypeSeed(now)
    }
  }
  return disposeGuard
}
