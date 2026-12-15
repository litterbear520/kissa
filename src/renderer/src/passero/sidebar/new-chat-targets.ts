import { useAppStore } from '@/store'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import { resumeEphemeralVmWorkspace } from '@/lib/workspace/activation/sidebar-worktree-activation'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { getDetectionTargetIdentityForWorktree } from '@/lib/agent-session/launch/inventory/agent-detection-target-inventory'
import { resolveTerminalAgentTabShortcut } from '@/components/terminal/keyboard-shortcuts/terminal-agent-tab-shortcut'
import { launchAgentTabShortcut } from '@/components/terminal/keyboard-shortcuts/agent-tab-shortcut-launch'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { getRepoExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { Repo } from '../../../../shared/repository/repo-types'

export async function startNewChatInWorkspace(
  worktreeId: string,
  executionHostId?: ExecutionHostId
): Promise<void> {
  const activated = activateAndRevealWorkspace(worktreeId, {
    navigationIntent: 'user-open',
    showWorkspaceList: true,
    revealInSidebar: false,
    // The chat is this workspace's first tab: no terminal is seeded into an empty one first.
    providesInitialSurface: true,
    ...(executionHostId ? { executionHostId } : {})
  })
  if (activated === false) {
    return
  }
  await resumeEphemeralVmWorkspace(worktreeId)
  const state = useAppStore.getState()
  if (state.activeWorktreeId !== worktreeId) {
    return
  }
  const shortcut = resolveTerminalAgentTabShortcut({
    activeWorktreeId: worktreeId,
    keybindings: state.keybindings,
    matchShortcut: (actionId) => actionId === 'tab.newAgent'
  })
  const detectionTarget = getDetectionTargetIdentityForWorktree(state, worktreeId)
  launchAgentTabShortcut(worktreeId, shortcut, () => {
    const latest = useAppStore.getState()
    return (
      latest.activeWorktreeId === worktreeId &&
      getDetectionTargetIdentityForWorktree(latest, worktreeId) === detectionTarget
    )
  })
}

export function findProjectChatWorkspace(
  repo: Repo
): { worktreeId: string; executionHostId: ExecutionHostId } | null {
  const hostId = getRepoExecutionHostId(repo)
  const worktrees = (selectWorktreesByRepo(useAppStore.getState())[repo.id] ?? []).filter(
    (worktree) => (worktree.hostId ?? hostId) === hostId
  )
  const target = worktrees.find((worktree) => worktree.isMainWorktree) ?? worktrees[0]
  return target ? { worktreeId: target.id, executionHostId: hostId } : null
}
