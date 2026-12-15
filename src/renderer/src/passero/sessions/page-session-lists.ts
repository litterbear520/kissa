import { useMemo } from 'react'
import type { AiVaultSession } from '../../../../shared/ai-vault/contracts/ai-vault-types'
import type { AiVaultSessionWorktreeInfo } from '../../../../shared/ai-vault/session-display/ai-vault-session-worktree'
import type { AiVaultSessionListGroup } from '@/components/right-sidebar/ai-vault/session-list/ai-vault-session-filters'

export function useWorkspaceStatusSessions(
  sessions: readonly AiVaultSession[],
  titleFallback: readonly AiVaultSession[] | null,
  workspaceStatus: 'active' | 'archived' | undefined,
  worktreeInfo: (session: AiVaultSession) => AiVaultSessionWorktreeInfo | null
): readonly [readonly AiVaultSession[], readonly AiVaultSession[] | null] {
  return useMemo(() => {
    if (workspaceStatus === undefined) {
      return [sessions, titleFallback] as const
    }
    const listed = (session: AiVaultSession) =>
      (worktreeInfo(session)?.status === 'archived') === (workspaceStatus === 'archived')
    return [sessions.filter(listed), titleFallback?.filter(listed) ?? null] as const
  }, [sessions, titleFallback, workspaceStatus, worktreeInfo])
}

export function usePageGroups(
  groups: readonly AiVaultSessionListGroup[],
  sessions: readonly AiVaultSession[],
  sessionsPage: { ungrouped: boolean } | undefined
): readonly AiVaultSessionListGroup[] {
  const ungrouped = sessionsPage?.ungrouped === true
  return useMemo(
    () => (ungrouped ? [{ key: 'all', label: null, sessions: [...sessions] }] : groups),
    [groups, sessions, ungrouped]
  )
}
