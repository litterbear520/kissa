import { create } from 'zustand'
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import { getRepoExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { isMainWindow } from '@/lib/workspace/ownership/window-ownership-client'
import { passeroKeepsEmptyWorkspaces } from './empty-workspace-policy'

export type NewChatTarget =
  | { kind: 'default' }
  | { kind: 'project'; repoId: string }
  | { kind: 'workspace'; worktreeId: string }

export type NewChatLocation = { kind: 'workspace'; worktreeId: string } | { kind: 'new-workspace' }

export type NewChatPlace = { repoId: string | null; location: NewChatLocation }

type NewChatRequest = { target: NewChatTarget; seq: number }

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
  const activeRepoId = repoOfWorktree(state, state.activeWorktreeId)
  return (
    (state.repos.some((repo) => repo.id === activeRepoId) ? activeRepoId : null) ??
    lastUsedRepoId(state) ??
    state.repos[0]?.id ??
    null
  )
}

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

// Project, workspace and tab windows keep their workspace selected, so they cannot show the new chat page.
export function newChatEntriesShown(): boolean {
  return isMainWindow()
}

function openNewWorkspaceOnWebClient(state: AppState, target: NewChatTarget): void {
  const repoId = target.kind === 'default' ? null : resolveNewChatPlace(state, target).repoId
  state.openModal('new-workspace-composer', {
    telemetrySource: 'sidebar',
    ...(repoId ? { initialRepoId: repoId } : {})
  })
}

export function openNewChat(target: NewChatTarget): void {
  const state = useAppStore.getState()
  if (!passeroKeepsEmptyWorkspaces()) {
    openNewWorkspaceOnWebClient(state, target)
    return
  }
  const repoId = target.kind === 'default' ? defaultRepoId(state) : null
  const resolved: NewChatTarget = repoId ? { kind: 'project', repoId } : target
  useNewChatRequest.setState((request) => ({ target: resolved, seq: request.seq + 1 }))
  state.setActivePendingWorktreeCreation(null)
  state.setActiveView('terminal')
  state.setActiveWorktree(null)
}
