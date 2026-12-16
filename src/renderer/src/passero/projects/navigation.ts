import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { revealTerminalPane } from '@/lib/workspace/activation/reveal-terminal-pane'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { onWorkspaceActivation } from '@/lib/workspace/activation/workspace-activation-signal'
import { activateStructuredAgentSessionTab } from '@/lib/agent-session/structured-agent-session-tab-activation'
import { openOrchestrationWorker } from '@/lib/open-orchestration-worker'
import { parsePaneKey } from '../../../../shared/workspace-layout/stable-pane-id'
import type { Tab } from '../../../../shared/workspace-layout/tab-groups/tab-types'
import { projectKey, type OwnerKey, type SessionRef, type WorkItem } from './model'
import { homeActions, ownerOfRoute, useHomeStore, type HomeRoute } from './store'

let navigating = 0

/** The Orca tab a session lives in: terminals are named by their terminal id, chats by their tab id. */
export function tabOfSession(
  tabs: Readonly<Record<string, readonly Tab[]>>,
  ref: SessionRef | null | undefined
): Tab | null {
  if (!ref) {
    return null
  }
  const list = tabs[ref.worktreeId] ?? []
  const byTab = ref.tabId ? list.find((t) => t.id === ref.tabId || t.entityId === ref.tabId) : null
  if (byTab) {
    return byTab
  }
  const chat = ref.chatSessionId
  return chat
    ? (list.find((t) => t.contentType === 'agent-session' && t.entityId === chat) ?? null)
    : null
}

// The page stands for the sidebar's Router or Project row, so revealing its session leaves the
// repos in the sidebar folded as the user left them.
function revealOpenTab(ref: SessionRef, tab: Tab): boolean {
  if (tab.contentType === 'terminal') {
    return revealTerminalPane(
      {
        worktreeId: ref.worktreeId,
        tabId: tab.entityId,
        leafId: (ref.paneKey && parsePaneKey(ref.paneKey)?.leafId) ?? null,
        executionHostId: ref.hostId
      },
      { revealInSidebar: false }
    )
  }
  if (tab.contentType !== 'agent-session' && tab.contentType !== 'room') {
    return false
  }
  if (
    activateAndRevealWorkspace(ref.worktreeId, {
      revealInSidebar: false,
      ...(ref.hostId ? { executionHostId: ref.hostId } : {})
    }) === false
  ) {
    return false
  }
  return activateStructuredAgentSessionTab({
    worktreeId: ref.worktreeId,
    tabId: tab.id,
    flashPane: true
  })
}

function reveal(ref: SessionRef | null): boolean {
  if (!ref) {
    return false
  }
  const tab = tabOfSession(useAppStore.getState().unifiedTabsByWorktree, ref)
  if (tab) {
    return revealOpenTab(ref, tab)
  }
  // A sleeping workspace restores its tabs as it opens.
  if (
    activateAndRevealWorkspace(ref.worktreeId, {
      revealInSidebar: false,
      ...(ref.hostId ? { executionHostId: ref.hostId } : {})
    }) === false
  ) {
    return false
  }
  const restored = tabOfSession(useAppStore.getState().unifiedTabsByWorktree, ref)
  return restored ? revealOpenTab(ref, restored) : false
}

function reopenWorker(item: WorkItem): void {
  const remote = Boolean(item.host)
  openOrchestrationWorker(
    {
      dispatchId: item.id,
      title: item.title,
      worktreeId: item.session?.worktreeId ?? null,
      chatSessionId: item.session?.chatSessionId ?? null,
      host: remote ? 'remote' : 'local',
      ...(remote ? { hostEnvironmentId: item.host } : {})
    },
    { kind: 'local' }
  )
}

function showGone(name: string): void {
  toast.info(
    translate('passero.homePanel.sessionGone', '{{name}} is not open anywhere.', { name }),
    { id: 'passero-home-session-gone' }
  )
}

function navigate(run: () => void): void {
  navigating++
  try {
    run()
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

function ownerName(owner: OwnerKey): string {
  return owner === 'router'
    ? 'Router'
    : (useHomeStore.getState().projects.find((p) => projectKey(p.id) === owner)?.name ?? owner)
}

function revealTab(owner: OwnerKey, tabId: string): void {
  navigate(() => {
    if (tabId === 'conv') {
      if (!reveal(convSessionOf(owner))) {
        showGone(ownerName(owner))
      }
      return
    }
    const item = useHomeStore.getState().items[tabId]
    if (!item) {
      return
    }
    if (reveal(item.session)) {
      return
    }
    if (item.kind === 'worker') {
      // Its tab is closed or gone: reopen it through its Dispatch, which says why when it cannot.
      reopenWorker(item)
    } else {
      showGone(item.title)
    }
  })
}

export function goHome(route: HomeRoute): void {
  if (route.kind === 'projects') {
    useAppStore.getState().setActiveView('terminal')
  }
  homeActions.go(route)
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

// The Projects list hides the right sidebar; leaving it gives back what the user had.
let sidebarBeforeList: boolean | null = null

function followRoute(route: HomeRoute | null, prev: HomeRoute | null): void {
  const app = useAppStore.getState()
  if (route?.kind === 'projects') {
    if (prev?.kind !== 'projects') {
      sidebarBeforeList = app.rightSidebarOpen
      app.setRightSidebarOpen(false)
    }
    return
  }
  if (prev?.kind === 'projects') {
    const before = sidebarBeforeList
    sidebarBeforeList = null
    app.setRightSidebarOpen(route ? true : (before ?? app.rightSidebarOpen))
  } else if (route && !prev) {
    app.setRightSidebarOpen(true)
  }
}

function leaveList(): void {
  if (navigating === 0 && useHomeStore.getState().route?.kind === 'projects') {
    homeActions.go(null)
  }
}

export function installHomeRouteGuard(): () => void {
  const stopRoute = useHomeStore.subscribe((s, prev) => {
    if (s.route !== prev.route) {
      followRoute(s.route, prev.route)
    }
  })
  // Picking any workspace, the open one included, or another view ends the Projects list.
  const stopActivation = onWorkspaceActivation(leaveList)
  const stopView = useAppStore.subscribeKeys(['activeView'], leaveList)
  const stopWorkspace = useAppStore.subscribeKeys(['activeWorktreeId'], (next) => {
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
  return () => {
    stopRoute()
    stopActivation()
    stopView()
    stopWorkspace()
  }
}
