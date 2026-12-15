import { useAppStore } from '@/store'
import { useRepoById } from '@/store/repos/use-repository-catalog'
import { useAppStoreWithHostStatuses } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import { getWorkspaceClientCreationActionPolicy } from '@/lib/workspace/creation/surface-policy/client-creation-action-policy'
import { isFolderRepo } from '../../../../shared/repository/repo-kind'
import { physicalWorkspaceOf } from '../../../../shared/workspace/identity/person-workspace-key'
import { parseWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'

/** Which of the +'s workspace actions this workspace can take: a browser where its host may open one,
 *  Changes where the right sidebar has that panel (not for a plain folder; a folder workspace has it). */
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
  const repoId = useAppStore((state) =>
    worktreeId ? (state.getKnownWorktreeById(worktreeId)?.repoId ?? null) : null
  )
  const repo = useRepoById(repoId)
  const folderWorkspace =
    parseWorkspaceKey(worktreeId ? physicalWorkspaceOf(worktreeId) : '')?.type === 'folder'
  return {
    browserDisabled: !browserEnabled,
    changesDisabled: !worktreeId || (!folderWorkspace && Boolean(repo && isFolderRepo(repo)))
  }
}
