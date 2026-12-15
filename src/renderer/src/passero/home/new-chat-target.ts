import { create } from 'zustand'
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import type { Repo } from '../../../../shared/repository/repo-types'
import { isMainWindow } from '@/lib/workspace/ownership/window-ownership-client'
import { passeroKeepsEmptyWorkspaces } from './empty-workspace-policy'

// A project or workspace on two hosts can keep one id, so every target names its host.
export type ProjectRef = { repoId: string; hostId: ExecutionHostId }
export type WorkspaceRef = { worktreeId: string; hostId: ExecutionHostId }

export type NewChatTarget =
  | { kind: 'default' }
  | { kind: 'project'; project: ProjectRef }
  | { kind: 'workspace'; workspace: WorkspaceRef }

export type NewChatLocation =
  | { kind: 'workspace'; workspace: WorkspaceRef }
  | { kind: 'new-workspace' }

export type NewChatPlace = { project: ProjectRef | null; location: NewChatLocation }

type NewChatRequest = { target: NewChatTarget; seq: number }

export const useNewChatRequest = create<NewChatRequest>(() => ({
  target: { kind: 'default' },
  seq: 0
}))

type PlaceState = Pick<
  AppState,
  | 'repos'
  | 'worktreesByRepo'
  | 'activeWorktreeId'
  | 'activeWorkspaceExecutionHostId'
  | 'worktreeNavHistory'
  | 'getKnownWorktreeById'
>

export function projectRefOf(repo: Repo): ProjectRef {
  return { repoId: repo.id, hostId: getRepoExecutionHostId(repo) }
}

export function findProject(state: Pick<PlaceState, 'repos'>, ref: ProjectRef): Repo | undefined {
  return state.repos.find(
    (repo) => repo.id === ref.repoId && getRepoExecutionHostId(repo) === ref.hostId
  )
}

// Rows without a hostId belong to the host of the project they are listed under.
export function projectWorkspaces(state: PlaceState, project: ProjectRef) {
  return (selectWorktreesByRepo(state)[project.repoId] ?? []).filter(
    (worktree) => (worktree.hostId ?? project.hostId) === project.hostId
  )
}

// A folder workspace's repoId names no project; the page then shows its location alone.
function projectOfWorkspace(
  state: PlaceState,
  worktreeId: string,
  hostId: ExecutionHostId | undefined
): ProjectRef | null {
  const worktree = state.getKnownWorktreeById(worktreeId, hostId)
  if (!worktree?.repoId) {
    return null
  }
  const repo = state.repos.find((candidate) => candidate.id === worktree.repoId)
  return {
    repoId: worktree.repoId,
    hostId:
      hostId ?? worktree.hostId ?? (repo ? getRepoExecutionHostId(repo) : LOCAL_EXECUTION_HOST_ID)
  }
}

/** The host a workspace shown in this window runs on: the selected one's, else its own row's. */
export function workspaceHostOf(
  state: PlaceState,
  worktreeId: string,
  hostId?: ExecutionHostId
): ExecutionHostId {
  const selectedHost =
    state.activeWorktreeId === worktreeId ? state.activeWorkspaceExecutionHostId : null
  return (
    hostId ??
    selectedHost ??
    projectOfWorkspace(state, worktreeId, undefined)?.hostId ??
    LOCAL_EXECUTION_HOST_ID
  )
}

function knownProject(state: PlaceState, project: ProjectRef | null): ProjectRef | null {
  return project && findProject(state, project) ? project : null
}

function lastUsedProject(state: PlaceState): ProjectRef | null {
  for (const entry of state.worktreeNavHistory.toReversed()) {
    const project =
      typeof entry === 'string'
        ? knownProject(state, projectOfWorkspace(state, entry, undefined))
        : null
    if (project) {
      return project
    }
  }
  return null
}

function defaultProject(state: PlaceState): ProjectRef | null {
  const active = state.activeWorktreeId
    ? knownProject(
        state,
        projectOfWorkspace(
          state,
          state.activeWorktreeId,
          state.activeWorkspaceExecutionHostId ?? undefined
        )
      )
    : null
  const first = state.repos[0]
  return active ?? lastUsedProject(state) ?? (first ? projectRefOf(first) : null)
}

export function projectChatWorkspace(state: PlaceState, project: ProjectRef): WorkspaceRef | null {
  if (!findProject(state, project)) {
    return null
  }
  const worktrees = projectWorkspaces(state, project)
  const worktree = worktrees.find((candidate) => candidate.isMainWorktree) ?? worktrees[0]
  return worktree ? { worktreeId: worktree.id, hostId: project.hostId } : null
}

export function projectChatPlace(state: PlaceState, project: ProjectRef | null): NewChatPlace {
  const workspace = project ? projectChatWorkspace(state, project) : null
  return {
    project,
    location: workspace ? { kind: 'workspace', workspace } : { kind: 'new-workspace' }
  }
}

export function resolveNewChatPlace(state: PlaceState, target: NewChatTarget): NewChatPlace {
  if (target.kind === 'workspace') {
    const { worktreeId, hostId } = target.workspace
    const project = projectOfWorkspace(state, worktreeId, hostId)
    if (project) {
      return { project, location: { kind: 'workspace', workspace: target.workspace } }
    }
  }
  return projectChatPlace(state, target.kind === 'project' ? target.project : defaultProject(state))
}

// Project, workspace and tab windows keep their workspace selected, so they cannot show the new chat page.
export function newChatEntriesShown(): boolean {
  return isMainWindow()
}

function openNewWorkspaceOnWebClient(state: AppState, target: NewChatTarget): void {
  const repoId =
    target.kind === 'default' ? null : (resolveNewChatPlace(state, target).project?.repoId ?? null)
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
  const project = target.kind === 'default' ? defaultProject(state) : null
  const resolved: NewChatTarget = project ? { kind: 'project', project } : target
  useNewChatRequest.setState((request) => ({ target: resolved, seq: request.seq + 1 }))
  state.setActivePendingWorktreeCreation(null)
  state.setActiveView('terminal')
  state.setActiveWorktree(null)
}
