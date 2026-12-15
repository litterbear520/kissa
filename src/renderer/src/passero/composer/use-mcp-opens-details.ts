import { useMemo } from 'react'
import type { NativeChatMcpTrayState } from '@/components/native-chat/mcp/use-native-chat-mcp-tray'
import { openDetailsConnectors, useDetailsWorkspaceShown } from '@/passero/details/details-state'

export function useMcpOpensDetails(tray: NativeChatMcpTrayState): NativeChatMcpTrayState {
  const detailsAvailable = useDetailsWorkspaceShown()
  return useMemo(
    () => (detailsAvailable ? { ...tray, isOpen: false, open: openDetailsConnectors } : tray),
    [tray, detailsAvailable]
  )
}
