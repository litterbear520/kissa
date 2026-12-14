import { create } from 'zustand'
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import { getRepoExecutionHostId } from '../../../../shared/execution-host/execution-host'

/** Where a "new chat" button or shortcut starts. */
export type NewChatTarget =
  /** Cmd+N and the sidebar's New session: the current or last used project, else the first. */
  | { kind: 'default' }
  /** A project row's New chat: that project's main workspace, else a new workspace. */
  | { kind: 'project'; repoId: string }
  /** A workspace row's or tab bar's New chat: that workspace. */
  | { kind: 'workspace'; worktreeId: string }

export type NewChatLocation = { kind: 'workspace'; worktreeId: string } | { kind: 'new-workspace' }

export type NewChatPlace = { repoId: string | null; location: NewChatLocation }

type NewChatRequest = { target: NewChatTarget; seq: number }

/** The last request; each one gives the page a fresh draft. */
export const useNewChatRequest = create<NewChatRequest>(() => ({
  target: { kind: 'default' },
  seq: 0
}))

type PlaceState = Pick<
  AppState,
  'repos' | 'worktreesByRepo' | 'activeWorktreeId' | 'worktreeNavHistory' | 'getKnownWorktreeById'
>

function repoOfWorktree(state: PlaceState, worktreeId: string | null): string | null {
  return worktreeId ? (state.getKnownWorktreeById(worktreeId)?.repoId ?? null) : null
}

function lastUsedRepoId(state: PlaceState): string | null {
  for (const entry of state.worktreeNavHistory.toReversed()) {
    const repoId = typeof entry === 'string' ? repoOfWorktree(state, entry) : null
    if (repoId && state.repos.some((repo) => repo.id === repoId)) {
      return repoId
    }
  }
  return null
}

function defaultRepoId(state: PlaceState): string | null {
  return (
    repoOfWorktree(state, state.activeWorktreeId) ??
    lastUsedRepoId(state) ??
    state.repos[0]?.id ??
    null
  )
}

/** The project's main workspace on the project's own host, else its first one there. */
export function projectChatWorkspaceId(state: PlaceState, repoId: string): string | null {
  const repo = state.repos.find((candidate) => candidate.id === repoId)
  if (!repo) {
    return null
  }
  const hostId = getRepoExecutionHostId(repo)
  const worktrees = (selectWorktreesByRepo(state)[repoId] ?? []).filter(
    (worktree) => (worktree.hostId ?? hostId) === hostId
  )
  return (worktrees.find((worktree) => worktree.isMainWorktree) ?? worktrees[0])?.id ?? null
}

export function projectChatPlace(state: PlaceState, repoId: string | null): NewChatPlace {
  const worktreeId = repoId ? projectChatWorkspaceId(state, repoId) : null
  return {
    repoId,
    location: worktreeId ? { kind: 'workspace', worktreeId } : { kind: 'new-workspace' }
  }
}

export function resolveNewChatPlace(state: PlaceState, target: NewChatTarget): NewChatPlace {
  if (target.kind === 'workspace') {
    const repoId = repoOfWorktree(state, target.worktreeId)
    if (repoId) {
      return { repoId, location: { kind: 'workspace', worktreeId: target.worktreeId } }
    }
  }
  return projectChatPlace(state, target.kind === 'project' ? target.repoId : defaultRepoId(state))
}

/** The one entry every New chat button and shortcut calls: shows the new chat page. */
export function openNewChat(target: NewChatTarget): void {
  const state = useAppStore.getState()
  // Resolve now: the page shows with no workspace selected, so "current" is gone after this.
  const repoId = target.kind === 'default' ? defaultRepoId(state) : null
  const resolved: NewChatTarget = repoId ? { kind: 'project', repoId } : target
  useNewChatRequest.setState((request) => ({ target: resolved, seq: request.seq + 1 }))
  state.setActivePendingWorktreeCreation(null)
  state.setActiveView('terminal')
  state.setActiveWorktree(null)
}
