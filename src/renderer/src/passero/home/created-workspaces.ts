type CreatedRun = (worktreeId: string, inView: boolean) => void

const waiting = new Map<string, CreatedRun>()

// Called by the creation flow once a creation has succeeded; cancelled and failed creations never call it.
export function notifyPasseroWorkspaceCreated(
  creationId: string,
  worktreeId: string,
  inView: boolean
): void {
  const run = waiting.get(creationId)
  waiting.delete(creationId)
  run?.(worktreeId, inView)
}

export function whenWorkspaceCreated(creationId: string, run: CreatedRun): void {
  waiting.set(creationId, run)
}
