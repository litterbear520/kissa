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
  toggleAutomation(owner: OwnerKey, index: number): void {
    const flip = <T extends { enabled: boolean }>(list: T[]): T[] =>
      list.map((a, i) => (i === index ? { ...a, enabled: !a.enabled } : a))
    useHomeStore.setState((s) =>
      owner === 'router'
        ? { router: s.router && { ...s.router, automations: flip(s.router.automations) } }
        : {
            projects: s.projects.map((p) =>
              projectKey(p.id) === owner ? { ...p, automations: flip(p.automations) } : p
            )
          }
    )
  },
  toggleSubscription(projectId: string, index: number): void {
    useHomeStore.setState((s) => ({
      projects: s.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              subscriptions: p.subscriptions.map((x, i) =>
                i === index ? { ...x, enabled: !x.enabled } : x
              )
            }
          : p
      )
    }))
  },
  // The Router's custom view is its daily report; a Project's is its weekly report.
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
