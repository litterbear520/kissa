import { useAppStore } from '@/store'
import { revealTerminalPane } from '@/lib/workspace/activation/reveal-terminal-pane'
import { activateAndRevealWorktree } from '@/lib/workspace/activation/worktree-activation'
import { projectKey, type OwnerKey, type SessionRef } from './model'
import { homeActions, ownerOfRoute, useHomeStore, type HomeRoute } from './store'

// A Router or Project page is the Router's or Lead's own workspace, and each open Worker tab is that Worker's
// workspace: switching tabs switches workspaces, so terminals, chats and paired hosts draw as they always do.

let navigating = 0

function reveal(ref: SessionRef): void {
  navigating++
  try {
    const executionHostId = ref.hostId
    if (ref.tabId) {
      revealTerminalPane({
        worktreeId: ref.worktreeId,
        tabId: ref.tabId,
        leafId: null,
        executionHostId
      })
    } else {
      activateAndRevealWorktree(ref.worktreeId, executionHostId ? { executionHostId } : undefined)
    }
  } finally {
    queueMicrotask(() => navigating--)
  }
}

export function convSessionOf(owner: OwnerKey): SessionRef | null {
  const s = useHomeStore.getState()
  if (owner === 'router') {
    return s.router?.session ?? null
  }
  return s.projects.find((p) => projectKey(p.id) === owner)?.leadSession ?? null
}

function revealTab(owner: OwnerKey, tabId: string): void {
  const s = useHomeStore.getState()
  const ref = tabId === 'conv' ? convSessionOf(owner) : (s.items[tabId]?.session ?? null)
  if (ref) {
    reveal(ref)
  }
}

export function goHome(route: HomeRoute): void {
  const before = useHomeStore.getState().route
  homeActions.go(route)
  // The page's panel is half of a Router or Project page; the Projects list is a page of its own.
  const sidebar = useAppStore.getState()
  if (route.kind === 'projects') {
    sidebar.setRightSidebarOpen(false)
  } else if (before === null || before.kind === 'projects') {
    sidebar.setRightSidebarOpen(true)
  }
  const owner = ownerOfRoute(route)
  if (owner) {
    revealTab(owner, useHomeStore.getState().activeTab[owner] ?? 'conv')
  }
}

export function openWorkerTab(id: string): void {
  homeActions.openWorker(id)
  const owner = ownerOfRoute(useHomeStore.getState().route)
  if (owner) {
    revealTab(owner, id)
  }
}

export function showPageTab(owner: OwnerKey, tabId: string): void {
  homeActions.showTab(owner, tabId)
  revealTab(owner, tabId)
}

export function closePageTab(owner: OwnerKey, tabId: string): void {
  const wasActive = useHomeStore.getState().activeTab[owner] === tabId
  homeActions.closeTab(owner, tabId)
  if (wasActive) {
    revealTab(owner, 'conv')
  }
}

/** The workspaces the current page owns: its own conversation's and its open Workers'. */
export function pageWorkspaces(): Set<string> {
  const s = useHomeStore.getState()
  const owner = ownerOfRoute(s.route)
  const ids = new Set<string>()
  if (!owner) {
    return ids
  }
  const conv = convSessionOf(owner)
  if (conv) {
    ids.add(conv.worktreeId)
  }
  for (const tab of s.tabs[owner] ?? []) {
    const ws = s.items[tab.id]?.session?.worktreeId
    if (ws) {
      ids.add(ws)
    }
  }
  return ids
}

/** Picking another workspace yourself (sidebar, switcher, shortcut) leaves the page. */
export function installHomeRouteGuard(): () => void {
  return useAppStore.subscribeKeys(['activeWorktreeId'], (next) => {
    if (navigating > 0) {
      return
    }
    const route = useHomeStore.getState().route
    if (!route || route.kind === 'projects') {
      return
    }
    const active = next.activeWorktreeId
    if (!active || !pageWorkspaces().has(active)) {
      homeActions.go(null)
    }
  })
}
