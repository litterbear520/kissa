import { useAppStore } from '@/store'
import { useRepoById } from '@/store/repos/use-repository-catalog'
import { useAppStoreWithHostStatuses } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import { getWorkspaceClientCreationActionPolicy } from '@/lib/workspace/creation/surface-policy/client-creation-action-policy'
import { isFolderRepo } from '../../../../shared/repository/repo-kind'
import { physicalWorkspaceOf } from '../../../../shared/workspace/identity/person-workspace-key'
import { parseWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import type { Repo } from '../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../shared/worktree/types'

// The right sidebar's rule (use-right-sidebar-activity-items): Changes is hidden only for a plain folder.
function hasChangesPanel(
  worktreeId: string,
  worktree: Pick<Worktree, 'taskFolderRoot' | 'taskFolderMembers'> | null,
  repo: Repo | null | undefined
): boolean {
  const folderWorkspace = parseWorkspaceKey(physicalWorkspaceOf(worktreeId))?.type === 'folder'
  const gitMembers =
    Boolean(worktree?.taskFolderRoot) &&
    (worktree?.taskFolderMembers?.some((member) => member.kind === 'git') ?? false)
  return folderWorkspace || !repo || !isFolderRepo(repo) || gitMembers
}

export function usePlusAvailability(worktreeId: string | null): {
  browserDisabled: boolean
  changesDisabled: boolean
} {
  const browserEnabled = useAppStoreWithHostStatuses((state, statuses) =>
    worktreeId
      ? getWorkspaceClientCreationActionPolicy(state, worktreeId, statuses)['managed-browser']
          .state === 'enabled'
      : false
  )
  const worktree = useAppStore((state) =>
    worktreeId ? (state.getKnownWorktreeById(worktreeId) ?? null) : null
  )
  const repo = useRepoById(worktree?.repoId ?? null)
  return {
    browserDisabled: !browserEnabled,
    changesDisabled: !worktreeId || !hasChangesPanel(worktreeId, worktree, repo)
  }
}
