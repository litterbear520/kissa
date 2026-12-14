import { useAppStore } from '@/store'
import { activateWorktreeFromSidebar } from '@/lib/workspace/activation/sidebar-worktree-activation'
import { getDetectionTargetIdentityForWorktree } from '@/lib/agent-session/launch/inventory/agent-detection-target-inventory'
import { resolveTerminalAgentTabShortcut } from '@/components/terminal/keyboard-shortcuts/terminal-agent-tab-shortcut'
import { launchAgentTabShortcut } from '@/components/terminal/keyboard-shortcuts/agent-tab-shortcut-launch'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { getRepoExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { Repo } from '../../../../shared/repository/repo-types'

/** Opens the workspace and a chat with its default agent, the same agent New Agent (tab.newAgent) opens. */
export async function startNewChatInWorkspace(
  worktreeId: string,
  executionHostId?: ExecutionHostId
): Promise<void> {
  await activateWorktreeFromSidebar(worktreeId, executionHostId)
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

/** A project's chat opens in its main worktree; false when the project has none loaded yet. */
export function startNewChatInProject(repo: Repo): boolean {
  const worktrees = useAppStore.getState().worktreesByRepo[repo.id] ?? []
  const target = worktrees.find((worktree) => worktree.isMainWorktree) ?? worktrees[0]
  if (!target) {
    return false
  }
  void startNewChatInWorkspace(target.id, target.hostId ?? getRepoExecutionHostId(repo))
  return true
}
