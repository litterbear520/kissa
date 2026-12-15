import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import { withRepoHostOwnership } from '@/store/slices/worktrees/listing/worktree-host-ownership'
import {
  LOCAL_EXECUTION_HOST_ID,
  normalizeExecutionHostId,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import type { WorkspaceRef } from './new-chat-target'

type CreatedRun = (workspace: WorkspaceRef, inView: boolean) => void

const waiting = new Map<string, CreatedRun>()

export function notifyPasseroWorkspaceCreated(
  creationId: string,
  worktree: { id: string; hostId?: ExecutionHostId | null },
  creationHostId: ExecutionHostId | null | undefined,
  inView: boolean
): void {
  const run = waiting.get(creationId)
  waiting.delete(creationId)
  // The catalog files the workspace under the host it was created on, as applyCreatedWorktree does.
  const filed = creationHostId
    ? withRepoHostOwnership({ hostId: worktree.hostId ?? undefined }, creationHostId)
    : { hostId: worktree.hostId ?? undefined }
  const hostId = normalizeExecutionHostId(filed.hostId ?? creationHostId) ?? LOCAL_EXECUTION_HOST_ID
  run?.({ worktreeId: worktree.id, hostId }, inView)
}

export function launchWhenCreated(
  creationId: string,
  run: (workspace: WorkspaceRef, inView: boolean) => Promise<boolean>
): Promise<boolean> {
  return new Promise((resolve) => {
    const repoId = useAppStore.getState().pendingWorktreeCreations[creationId]?.request.repoId
    const workspaceKeys = (state: AppState): string[] =>
      (repoId ? (selectWorktreesByRepo(state)[repoId] ?? []) : []).map(
        (worktree) => `${worktree.hostId ?? ''}:${worktree.id}`
      )
    const notOurs = new Set(workspaceKeys(useAppStore.getState()))
    let stop = (): void => {}
    const finish = (launched: boolean | Promise<boolean>): void => {
      stop()
      waiting.delete(creationId)
      resolve(launched)
    }
    const check = (state: AppState): void => {
      const entry = state.pendingWorktreeCreations[creationId]
      if (entry?.status === 'error') {
        // A workspace that appears while this creation sits failed came from another creation.
        workspaceKeys(state).forEach((key) => notOurs.add(key))
      } else if (!entry && workspaceKeys(state).every((key) => notOurs.has(key))) {
        finish(false)
      }
    }
    waiting.set(creationId, (workspace, inView) =>
      finish(run(workspace, inView).catch(() => false))
    )
    stop = useAppStore.subscribe(check)
    check(useAppStore.getState())
  })
}

export type CreationClaim = {
  readonly onCreated: () => void
  readonly finish: () => string | null
}

export function claimNextCreation(): CreationClaim {
  const added: string[] = []
  let claimed: string | null = null
  const unsubscribe = useAppStore.subscribe((state, prev) => {
    if (state.pendingWorktreeCreations === prev.pendingWorktreeCreations) {
      return
    }
    for (const id of Object.keys(state.pendingWorktreeCreations)) {
      if (!(id in prev.pendingWorktreeCreations)) {
        added.push(id)
      }
    }
  })
  return {
    onCreated: () => {
      claimed ??= added.at(-1) ?? null
    },
    finish: () => {
      unsubscribe()
      return claimed && useAppStore.getState().pendingWorktreeCreations[claimed] ? claimed : null
    }
  }
}

export async function submitAndClaimCreation(
  holder: { current: CreationClaim | null },
  submit: () => Promise<void>
): Promise<string | null> {
  const claim = claimNextCreation()
  holder.current = claim
  let creationId: string | null = null
  try {
    await submit()
  } finally {
    holder.current = null
    creationId = claim.finish()
  }
  return creationId
}
