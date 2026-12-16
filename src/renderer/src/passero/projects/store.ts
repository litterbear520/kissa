import { create } from 'zustand'
import type { AnswerState } from './home-feedback'
import {
  ITEM_GROUPS,
  projectKey,
  type ConversationEntry,
  type GlyphIcon,
  type ItemStatus,
  type OwnerKey,
  type Project,
  type RouterConfig,
  type WorkItem
} from './model'

export type HomeRoute = { kind: 'router' } | { kind: 'project'; id: string } | { kind: 'projects' }

export type RightTab = 'items' | 'chats' | 'connectors' | 'files' | `view:${string}`

export type PageTab = { kind: 'worker'; id: string }

export type SettingsSection =
  | 'general'
  | 'notifications'
  | 'memory'
  | 'environment'
  | 'usage'
  | 'advanced'

export type NewProjectPrefill = {
  name?: string
  glyph?: GlyphIcon
  goal?: string
  repos?: string[]
  moveWorkerId?: string
}

export type HomeDialog =
  | { kind: 'new-project'; prefill: NewProjectPrefill | null }
  | { kind: 'settings'; section: SettingsSection; projectId: string | null }

type HomeState = {
  route: HomeRoute | null
  router: RouterConfig | null
  projects: Project[]
  items: Record<string, WorkItem>
  workers: Partial<Record<OwnerKey, string[]>>
  conversations: Partial<Record<OwnerKey, ConversationEntry[]>>
  tabs: Partial<Record<OwnerKey, PageTab[]>>
  activeTab: Partial<Record<OwnerKey, string>>
  rightTab: RightTab
  closedGroups: ItemStatus[]
  selected: string[]
  showArchived: boolean
  homePath: string | null
  dialog: HomeDialog | null
  closedDocks: string[]
  /** Typed answers and their send state, by `askKey`, so each question keeps its own. */
  drafts: Record<string, string>
  answerStates: Record<string, AnswerState>
  /** Why the last write of a Project field failed, by `saveKey`; the backend sets and clears it. */
  saveErrors: Record<string, string>
  /** Projects the user asked to delete; the backend removes each once its folder is moved away. */
  deleting: string[]
}

export const useHomeStore = create<HomeState>()(() => ({
  route: null,
  router: null,
  projects: [],
  items: {},
  workers: {},
  conversations: {},
  tabs: {},
  activeTab: {},
  rightTab: 'items',
  closedGroups: ['done'],
  selected: [],
  showArchived: false,
  homePath: null,
  dialog: null,
  closedDocks: ['router'],
  drafts: {},
  answerStates: {},
  saveErrors: {},
  deleting: []
}))

export function ownerOfRoute(route: HomeRoute | null): OwnerKey | null {
  if (!route || route.kind === 'projects') {
    return null
  }
  return route.kind === 'router' ? 'router' : projectKey(route.id)
}

export function liveProjects(state: Pick<HomeState, 'projects'>): Project[] {
  return state.projects.filter((p) => !p.archived)
}

export function workersOf(
  state: Pick<HomeState, 'items' | 'workers'>,
  owner: OwnerKey
): WorkItem[] {
  return (state.workers[owner] ?? []).map((id) => state.items[id]).filter(Boolean)
}

export function itemsFor(
  state: Pick<HomeState, 'items' | 'workers' | 'projects'>,
  owner: OwnerKey
): WorkItem[] {
  if (owner !== 'router') {
    return workersOf(state, owner)
  }
  return [
    ...workersOf(state, 'router'),
    ...liveProjects(state).flatMap((p) => workersOf(state, projectKey(p.id)))
  ]
}

export function groupItems(items: WorkItem[]): Record<ItemStatus, WorkItem[]> {
  const groups: Record<ItemStatus, WorkItem[]> = { decide: [], review: [], run: [], done: [] }
  for (const item of items) {
    groups[item.status].push(item)
  }
  for (const g of ITEM_GROUPS) {
    groups[g].sort((a, b) => b.updatedAt - a.updatedAt)
  }
  return groups
}

export function countWaiting(items: WorkItem[]): number {
  return items.filter((i) => i.status === 'decide' || i.status === 'review').length
}

export function countRunning(items: WorkItem[]): number {
  return items.filter((i) => i.status === 'run').length
}

export const homeActions = {
  go(route: HomeRoute | null): void {
    useHomeStore.setState((s) => {
      const next: Partial<HomeState> = { route, selected: [] }
      if (route?.kind === 'project') {
        next.projects = s.projects.map((p) => (p.id === route.id ? { ...p, unread: false } : p))
      }
      if (s.rightTab.startsWith('view:')) {
        next.rightTab = 'items'
      }
      return next
    })
  },
  setRightTab(rightTab: RightTab): void {
    useHomeStore.setState({ rightTab })
  },
  toggleGroup(group: ItemStatus): void {
    useHomeStore.setState((s) => ({
      closedGroups: s.closedGroups.includes(group)
        ? s.closedGroups.filter((g) => g !== group)
        : [...s.closedGroups, group]
    }))
  },
  toggleSelected(id: string): void {
    useHomeStore.setState((s) => ({
      selected: s.selected.includes(id) ? s.selected.filter((x) => x !== id) : [...s.selected, id]
    }))
  },
  clearSelected(): void {
    useHomeStore.setState({ selected: [] })
  },
  openWorker(id: string): void {
    useHomeStore.setState((s) => {
      const item = s.items[id]
      if (!item) {
        return {}
      }
      const here = ownerOfRoute(s.route)
      const owner = here === 'router' || here === item.owner ? here : item.owner
      const route: HomeRoute =
        owner === 'router'
          ? { kind: 'router' }
          : { kind: 'project', id: owner.slice('project:'.length) }
      const tabs = s.tabs[owner] ?? []
      return {
        route,
        items: { ...s.items, [id]: { ...item, unread: false } },
        tabs: tabs.some((t) => t.id === id)
          ? s.tabs
          : { ...s.tabs, [owner]: [...tabs, { kind: 'worker', id }] },
        activeTab: { ...s.activeTab, [owner]: id }
      }
    })
  },
  showTab(owner: OwnerKey, tabId: string): void {
    useHomeStore.setState((s) => ({ activeTab: { ...s.activeTab, [owner]: tabId } }))
  },
  closeTab(owner: OwnerKey, tabId: string): void {
    useHomeStore.setState((s) => ({
      tabs: { ...s.tabs, [owner]: (s.tabs[owner] ?? []).filter((t) => t.id !== tabId) },
      activeTab: s.activeTab[owner] === tabId ? { ...s.activeTab, [owner]: 'conv' } : s.activeTab
    }))
  },
  resolve(ids: string[]): void {
    useHomeStore.setState((s) => {
      const items = { ...s.items }
      for (const id of ids) {
        if (items[id]) {
          items[id] = { ...items[id], status: 'done', unread: false, updatedAt: Date.now() }
        }
      }
      return { items, selected: [] }
    })
  },
  reopen(id: string): void {
    useHomeStore.setState((s) => {
      const item = s.items[id]
      if (!item) {
        return {}
      }
      const status: ItemStatus = item.ask && item.ask.picked === null ? 'decide' : 'review'
      return { items: { ...s.items, [id]: { ...item, status, updatedAt: Date.now() } } }
    })
  },
  /** `askId`: the question the card showed, so a pick never lands on a newer question. */
  pick(id: string, option: number | 'own', ownAnswer?: string, askId?: string): void {
    useHomeStore.setState((s) => {
      const item = s.items[id]
      if (!item?.ask || item.ask.picked !== null || (askId && item.ask.id !== askId)) {
        return {}
      }
      return {
        items: {
          ...s.items,
          [id]: { ...item, status: 'run', ask: { ...item.ask, picked: option, ownAnswer } }
        }
      }
    })
  },
  moveToProject(id: string, projectId: string): void {
    useHomeStore.setState((s) => {
      const item = s.items[id]
      if (!item) {
        return {}
      }
      const to = projectKey(projectId)
      const workers = { ...s.workers }
      workers[item.owner] = (workers[item.owner] ?? []).filter((x) => x !== id)
      workers[to] = [...(workers[to] ?? []), id]
      return { workers, items: { ...s.items, [id]: { ...item, owner: to } } }
    })
  },
  setPinned(projectId: string, pinned: boolean): void {
    useHomeStore.setState((s) => ({
      projects: s.projects.map((p) => (p.id === projectId ? { ...p, pinned } : p))
    }))
  },
  setArchived(projectId: string, archived: boolean): void {
    useHomeStore.setState((s) => ({
      projects: s.projects.map((p) => (p.id === projectId ? { ...p, archived } : p)),
      route:
        archived && s.route?.kind === 'project' && s.route.id === projectId
          ? { kind: 'router' }
          : s.route
    }))
  },
  markUnread(projectId: string): void {
    useHomeStore.setState((s) => ({
      projects: s.projects.map((p) => (p.id === projectId ? { ...p, unread: true } : p))
    }))
  },
  addProject(project: Project): void {
    useHomeStore.setState((s) => ({
      projects: [project, ...s.projects],
      workers: { ...s.workers, [projectKey(project.id)]: [] },
      route: { kind: 'project', id: project.id },
      rightTab: 'items'
    }))
  },
  requestDelete(projectId: string): void {
    useHomeStore.setState((s) =>
      s.deleting.includes(projectId) ? {} : { deleting: [...s.deleting, projectId] }
    )
  },
  removeProject(projectId: string): void {
    useHomeStore.setState((s) => {
      const key = projectKey(projectId)
      const gone = new Set(s.workers[key] ?? [])
      const workers = { ...s.workers }
      delete workers[key]
      const tabs = Object.fromEntries(
        Object.entries(s.tabs)
          .filter(([owner]) => owner !== key)
          .map(([owner, list]) => [owner, list?.filter((t) => !gone.has(t.id))])
      )
      const activeTab = Object.fromEntries(
        Object.entries(s.activeTab).flatMap(([owner, tab]) =>
          owner === key ? [] : [[owner, tab && gone.has(tab) ? 'conv' : tab]]
        )
      )
      const { [key]: _conversation, ...conversations } = s.conversations
      return {
        projects: s.projects.filter((p) => p.id !== projectId),
        workers,
        items: Object.fromEntries(Object.entries(s.items).filter(([id]) => !gone.has(id))),
        tabs,
        activeTab,
        conversations,
        selected: s.selected.filter((id) => !gone.has(id)),
        route:
          s.route?.kind === 'project' && s.route.id === projectId ? { kind: 'router' } : s.route
      }
    })
  },
  updateProject(projectId: string, patch: Partial<Project>): void {
    useHomeStore.setState((s) => ({
      projects: s.projects.map((p) => (p.id === projectId ? { ...p, ...patch } : p))
    }))
  },
  updateRouter(patch: Partial<RouterConfig>): void {
    useHomeStore.setState((s) => (s.router ? { router: { ...s.router, ...patch } } : {}))
  }
}
