import { projectKey, type OwnerKey } from '../model'
import { useHomeStore, type RightTab } from '../store'

export const panelActions = {
  toggleDock(key: string): void {
    useHomeStore.setState((s) => ({
      closedDocks: s.closedDocks.includes(key)
        ? s.closedDocks.filter((k) => k !== key)
        : [...s.closedDocks, key]
    }))
  },
  addView(owner: OwnerKey): void {
    const view = owner === 'router' ? 'report' : 'week'
    useHomeStore.setState((s) => {
      const rightTab: RightTab = `view:${view}`
      if (owner === 'router') {
        const router = s.router
        return router && !router.views.includes(view)
          ? { router: { ...router, views: [...router.views, view] }, rightTab }
          : { rightTab }
      }
      return {
        rightTab,
        projects: s.projects.map((p) =>
          projectKey(p.id) === owner && !(p.views ?? []).includes(view)
            ? { ...p, views: [...(p.views ?? []), view] }
            : p
        )
      }
    })
  }
}
