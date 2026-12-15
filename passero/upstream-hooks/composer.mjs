export const HOOKS = [
  {
    file: 'src/renderer/src/components/native-chat/composer/controls/NativeChatComposerActions.tsx',
    contains: [
      "import { ChatPlusMenu } from '@/passero/composer/ChatPlusMenu'",
      'const plusMenu = <ChatPlusMenu attachDisabled={attachDisabled} onAttach={onAttach} />',
      "{ id: 'attach', priority: 6, content: plusMenu }"
    ],
    why: "The chat composer's + is Passero's small menu, as on the greeting page: Add files or images, then Open terminal, Open browser and View changes in the chat's workspace. The launch prompt keeps the plain attach button, which the greeting page clicks from its menu.",
    onConflict:
      "Keep upstream's version, then render ChatPlusMenu (src/renderer/src/passero/composer/ChatPlusMenu.tsx) as the toolbar's 'attach' control with the same attachDisabled and onAttach the attach button gets. Leave the launchPrompt branch on NativeChatAttachButton. If upstream adds items to its attach control, add them to PasseroPlusMenu."
  },
  {
    file: 'src/renderer/src/components/native-chat/composer/NativeChatComposer.tsx',
    contains: [
      "import { PasseroComposerChatProvider } from '@/passero/composer/ChatPlusMenu'",
      'tabId={props.terminalTabId}',
      'worktreeId={props.structuredTransport?.worktreeId}',
      '</PasseroComposerChatProvider>'
    ],
    why: "ChatPlusMenu opens the terminal, browser and changes in the chat's own workspace, which it finds from the composer's tab and transport through this provider.",
    onConflict:
      "Keep upstream's version, then wrap <NativeChatComposerPane> in <PasseroComposerChatProvider tabId={props.terminalTabId} worktreeId={props.structuredTransport?.worktreeId}>. If upstream renames terminalTabId or moves worktreeId off the structured transport, pass the new names."
  },
  {
    file: 'src/renderer/src/components/native-chat/host-access/NativeChatEmptyState.tsx',
    contains: ['subtitle: null'],
    absent: ["'components.native-chat.state.empty.subtitle'"],
    why: "An empty chat shows its icon and title only; the hint sentence under it ('Ask the agent to inspect code, explain output, or make a change') is the kind of helper text Passero removes.",
    onConflict:
      "Keep upstream's version, then return subtitle: null from emptyStateCopy's 'empty' case. The bot persona's own subtitle stays."
  }
]
