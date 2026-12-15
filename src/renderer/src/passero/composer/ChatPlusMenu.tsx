import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { useAppStore } from '@/store'
import { useBotForWorkspace, useBotGroupForWorkspace } from '@/components/bots/bot-workspace'
import { createNativeChatTabOwnerSelector } from '@/components/native-chat/pane/ownership/native-chat-tab-owner'
import { isFloatingWorkspaceId } from '../../../../shared/workspace/identity/floating-workspace-worktree'
import { runPlusAction, runPlusActionInOpenWorkspace } from '@/passero/home/new-chat-launch'
import { PasseroPlusMenu, type PasseroPlusWorkspace } from './PasseroPlusMenu'
import { usePlusAvailability } from './use-plus-availability'

/** The chat tab a composer writes to, and its workspace when the transport already knows it. */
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

function useChatWorkspace(): string | null {
  const chat = useContext(PasseroComposerChatContext)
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

/** The chat composer's +: the greeting page's menu, acting on the chat's own workspace. */
export function ChatPlusMenu({
  onAttach,
  attachDisabled
}: {
  onAttach: () => void
  attachDisabled?: boolean
}): React.JSX.Element {
  const worktreeId = useChatWorkspace()
  const availability = usePlusAvailability(worktreeId)
  const workspace: PasseroPlusWorkspace | null = worktreeId
    ? {
        run: (action) => {
          void (useAppStore.getState().activeWorktreeId === worktreeId
            ? runPlusActionInOpenWorkspace(worktreeId, action)
            : runPlusAction(worktreeId, action))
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
