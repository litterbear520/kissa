import { useMemo } from 'react'
import { useAppStore } from '@/store'
import type { NativeChatMcpTrayState } from '@/components/native-chat/mcp/use-native-chat-mcp-tray'
import { openDetailsConnectors, useDetailsWorkspaceShown } from '@/passero/details/details-state'

export function useMcpOpensDetails(
  tray: NativeChatMcpTrayState,
  worktreeId: string | undefined
): NativeChatMcpTrayState {
  const detailsShowsThisChat = useAppStore(
    (state) => worktreeId !== undefined && state.activeWorktreeId === worktreeId
  )
  const detailsAvailable = useDetailsWorkspaceShown() && detailsShowsThisChat
  return useMemo(
    () => (detailsAvailable ? { ...tray, isOpen: false, open: openDetailsConnectors } : tray),
    [tray, detailsAvailable]
  )
}
