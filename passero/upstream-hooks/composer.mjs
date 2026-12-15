export const HOOKS = [
  {
    file: 'src/renderer/src/components/native-chat/composer/controls/NativeChatComposerActions.tsx',
    contains: [
      "import { ChatPlusMenu } from '@/passero/composer/ChatPlusMenu'",
      'const plusMenu = <ChatPlusMenu attachDisabled={attachDisabled} onAttach={onAttach} />',
      "{ id: 'attach', priority: 6, content: plusMenu, overflow: () => attach }"
    ],
    why: "The chat composer's + is Passero's small menu, as on the greeting page: Add files or images, then Open terminal, Open browser and View changes in the chat's workspace. The launch prompt keeps the plain attach button, which the greeting page clicks from its menu.",
    onConflict:
      "Keep upstream's version, then render ChatPlusMenu (src/renderer/src/passero/composer/ChatPlusMenu.tsx) as the toolbar's 'attach' control with the same attachDisabled and onAttach the attach button gets. Leave the launchPrompt branch on NativeChatAttachButton, and keep the plain attach button as the control's overflow, so the toolbar's More popover never nests the menu. If upstream adds items to its attach control, add them to PasseroPlusMenu."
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
  },
  {
    file: 'src/renderer/src/i18n/locales/en.json',
    absent: ['"subtitle": "Ask {{value0}} to inspect code, explain output, or make a change."'],
    contains: ['"title": "Start a chat with {{value0}}"'],
    why: "The empty chat's hint sentence is gone from NativeChatEmptyState, so its key components.native-chat.state.empty.subtitle is deleted from every locale catalog (the localization extraction check rejects keys no source reads).",
    onConflict:
      "Keep upstream's version, then delete components.native-chat.state.empty.subtitle again from every catalog in src/renderer/src/i18n/locales and run pnpm sync:localization-runtime-catalog."
  },
  {
    file: 'src/renderer/src/components/native-chat/composer/submit/use-native-chat-structured-composer-transport.ts',
    contains: [
      "import { useMcpOpensDetails } from '@/passero/composer/use-mcp-opens-details'",
      'const mcpTray = useMcpOpensDetails(',
      'useNativeChatMcpTray(props.sessionId, props.isVisible),\n    worktreeId\n  )'
    ],
    why: "`/mcp` opens the Details panel's Connectors section (ticket 08) instead of the tray above the composer, wherever Details can show; on a bot's page, which has no Details, the tray stays.",
    onConflict:
      "Keep upstream's version, then wrap the useNativeChatMcpTray(...) result in useMcpOpensDetails (src/renderer/src/passero/composer/use-mcp-opens-details.ts) with the chat's worktreeId, so only a chat in the workspace on screen (not a floating terminal's) sends /mcp to Details. If upstream renames the tray state's open or isOpen, rename them there too."
  }
]
