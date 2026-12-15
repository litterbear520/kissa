import { Suspense, useMemo } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { useAppStore } from '@/store'
import { isBotPage } from '@/components/bots/bot-workspace'
import { passeroKeepsEmptyWorkspaces } from './empty-workspace-policy'
import { workspaceHostOf, type NewChatTarget } from './new-chat-target'
import { isFloatingWorkspaceId } from '../../../../shared/workspace/identity/floating-workspace-worktree'

const NewChatSurface = lazy(() =>
  import('./NewChatPage').then((module) => ({ default: module.NewChatSurface }))
)

export function EmptyWorkspaceNewChat({
  worktreeId,
  groupId
}: {
  worktreeId: string
  groupId: string
}): React.JSX.Element | null {
  const empty = useAppStore(
    (state) =>
      (state.groupsByWorktree[worktreeId] ?? []).find((group) => group.id === groupId)?.tabOrder
        .length === 0
  )
  const hostId = useAppStore((state) => workspaceHostOf(state, worktreeId))
  const target = useMemo<NewChatTarget>(
    () => ({ kind: 'workspace', workspace: { worktreeId, hostId } }),
    [worktreeId, hostId]
  )
  if (
    !empty ||
    !passeroKeepsEmptyWorkspaces() ||
    isFloatingWorkspaceId(worktreeId) ||
    isBotPage(worktreeId)
  ) {
    return null
  }
  return (
    <div className="absolute inset-0 flex flex-col bg-background">
      <Suspense fallback={null}>
        <NewChatSurface target={target} />
      </Suspense>
    </div>
  )
}
