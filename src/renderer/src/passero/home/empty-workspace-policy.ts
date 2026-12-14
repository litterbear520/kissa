import { isWebClient } from '@/components/sidebar/workspace-card/controller/worktree-card-model'
import { useAppStore } from '@/store'
import {
  activationSeedsUserDefaultSurface,
  type WorktreeActivationSurfaceSelection
} from '@/lib/workspace/activation/worktree-activation-surface-selection'

/** Desktop shows the new chat page in an empty workspace instead of opening a terminal or chat
 *  there. Paired web clients keep the host's seeded surfaces, which their tab sync mirrors. */
export function passeroKeepsEmptyWorkspaces(): boolean {
  return !isWebClient()
}

/** A plain user open of an empty workspace provides its own surface, the new chat page. Opens that
 *  chose an agent, startup, setup or default tabs, and workspaces that still hold tabs, keep theirs. */
export function withPasseroEmptyOpen<T extends WorktreeActivationSurfaceSelection>(
  workspaceKey: string,
  opts: T | undefined
): T | undefined {
  return opts &&
    passeroKeepsEmptyWorkspaces() &&
    activationSeedsUserDefaultSurface(opts) &&
    useAppStore.getState().reconcileWorktreeTabModel(workspaceKey).renderableTabCount === 0
    ? { ...opts, providesInitialSurface: true }
    : opts
}
