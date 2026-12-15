import { useAppStore } from '@/store'
import {
  LOCAL_EXECUTION_HOST_ID,
  normalizeExecutionHostId,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import type { WorkspaceRef } from './new-chat-target'

type CreatedRun = (workspace: WorkspaceRef, inView: boolean) => void

const waiting = new Map<string, CreatedRun>()

// Called by the creation flow once a creation has succeeded, also when another window owns the workspace; cancelled and failed creations never call it.
export function notifyPasseroWorkspaceCreated(
  creationId: string,
  worktree: { id: string; hostId?: ExecutionHostId | null },
  creationHostId: ExecutionHostId | null | undefined,
  inView: boolean
): void {
  const run = waiting.get(creationId)
  waiting.delete(creationId)
  const hostId =
    normalizeExecutionHostId(worktree.hostId ?? creationHostId) ?? LOCAL_EXECUTION_HOST_ID
  run?.({ worktreeId: worktree.id, hostId }, inView)
}

export function whenWorkspaceCreated(creationId: string, run: CreatedRun): void {
  waiting.set(creationId, run)
}

export type CreationClaim = {
  /** Pass as the composer's onCreated: it fires in the same turn that adds this submit's pending creation. */
  readonly onCreated: () => void
  /** Stops watching; the claimed creation's id, or null when none started or it is gone. */
  readonly finish: () => string | null
}

/** Tells which pending creation one submit started, even when other creations start meanwhile. */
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

/** Runs one submit and returns the creation it started, or null when none started. */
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
