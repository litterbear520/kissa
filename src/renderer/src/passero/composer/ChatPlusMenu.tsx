import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { useAppStore } from '@/store'
import { useBotForWorkspace, useBotGroupForWorkspace } from '@/components/bots/bot-workspace'
import { createNativeChatTabOwnerSelector } from '@/components/native-chat/pane/ownership/native-chat-tab-owner'
import { isFloatingWorkspaceId } from '../../../../shared/workspace/identity/floating-workspace-worktree'
import { runPlusActionInOpenWorkspace } from '@/passero/home/new-chat-launch'
import { PasseroPlusMenu, type PasseroPlusWorkspace } from './PasseroPlusMenu'
import { usePlusAvailability } from './use-plus-availability'

export type PasseroComposerChat = { tabId: string; worktreeId?: string }

const PasseroComposerChatContext = createContext<PasseroComposerChat | null>(null)

export function PasseroComposerChatProvider({
  tabId,
  worktreeId,
  children
}: PasseroComposerChat & { children: ReactNode }): React.JSX.Element {
  const chat = useMemo(() => ({ tabId, worktreeId }), [tabId, worktreeId])
  return (
    <PasseroComposerChatContext.Provider value={chat}>
      {children}
    </PasseroComposerChatContext.Provider>
  )
}

function useChatWorkspace(chat: PasseroComposerChat | null): string | null {
  const selectOwner = useMemo(
    () => (chat ? createNativeChatTabOwnerSelector(chat.tabId) : () => null),
    [chat]
  )
  const owner = useAppStore(selectOwner)
  const worktreeId = chat?.worktreeId ?? owner
  const bot = useBotForWorkspace(worktreeId)
  const group = useBotGroupForWorkspace(worktreeId)
  return worktreeId && !isFloatingWorkspaceId(worktreeId) && !bot && !group ? worktreeId : null
}

export function ChatPlusMenu({
  onAttach,
  attachDisabled
}: {
  onAttach: () => void
  attachDisabled?: boolean
}): React.JSX.Element {
  const chat = useContext(PasseroComposerChatContext)
  const worktreeId = useChatWorkspace(chat)
  const availability = usePlusAvailability(worktreeId)
  const workspace: PasseroPlusWorkspace | null = worktreeId
    ? {
        run: (action) => {
          // The chat's own group, so a split pane's terminal opens beside it, as the tab bar's + does.
          const groupId = useAppStore
            .getState()
            .unifiedTabsByWorktree[worktreeId]?.find(
              (tab) => tab.id === chat?.tabId || tab.entityId === chat?.tabId
            )?.groupId
          void runPlusActionInOpenWorkspace(worktreeId, action, groupId)
        },
        ...availability
      }
    : null
  return (
    <PasseroPlusMenu
      onAttach={onAttach}
      attachDisabled={attachDisabled}
      workspace={workspace}
      className="pointer-coarse:size-11"
    />
  )
}
