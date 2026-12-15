export const HOOKS = [
  {
    file: 'src/renderer/src/App.tsx',
    contains: [
      "import { installBotPageRouting } from './passero/bot-page/bot-page-state'",
      'const disposeBotPageRouting = installBotPageRouting()'
    ],
    why: "A bot page's Home, Chats, People, Connectors and Files tabs live in a row on the page (src/renderer/src/passero/bot-page/). Callers still route to them through the right sidebar (setRightSidebarTab then setRightSidebarOpen); installBotPageRouting shows that tab on the page instead and puts the sidebar's tab and open state back. Opening any tab of the page goes back to the chat.",
    onConflict:
      "Keep upstream's version, then put the import back after the details-state import and call installBotPageRouting() once at module level, passing its dispose to import.meta.hot?.dispose, next to installDetailsRouting."
  },
  {
    file: 'src/renderer/src/components/tab-group/TabGroupPanel.tsx',
    contains: ["import { BotPageTabs } from '@/passero/bot-page/BotPageTabs'", '<BotPageTabs'],
    why: "The bot page's tab row sits under the top-right group's tab strip, and the shown tab's panel covers that group's chat panes from the row down (pane hosts are z-10 overlays outside the group, so the panel is a z-20 layer inside the group's root).",
    onConflict:
      "Keep upstream's version, then render <BotPageTabs worktreeId={worktreeId} groupId={groupId} visible={isVisible} edges={outerEdges} /> in the group's root right before TabGroupBodyDroppable, after the paused banner, and import it."
  },
  {
    file: 'src/renderer/src/app-shell/chrome/use-app-chrome-layout.ts',
    contains: [
      "import { useRightSidebarHasTabs } from '@/passero/bot-page/right-sidebar-on-bot-page'",
      'const rightSidebarHasTabs = useRightSidebarHasTabs()',
      'const showRightSidebarControls = canShowRightSidebarForView(activeView) && rightSidebarHasTabs'
    ],
    why: "With a bot's tabs on its page, its right sidebar keeps only plugin tabs and a group's keeps none. A page with no tab left hides the right sidebar and its toggle.",
    onConflict:
      "Keep upstream's version, then call useRightSidebarHasTabs() into rightSidebarHasTabs and AND it into showRightSidebarControls."
  },
  {
    file: 'src/renderer/src/components/bots/bot-connector-page.ts',
    contains: ['export const readBotConnectorPage = readPage'],
    why: "Pressing the bot page's shown Connectors tab again goes back to the connector list while a connector's page shows, else back to the chat; the row reads which page shows.",
    onConflict:
      "Keep upstream's version, then export the module's current open connector page (the value useBotConnectorPage subscribes to) as readBotConnectorPage."
  },
  {
    file: 'src/renderer/src/components/right-sidebar/file-explorer/panel/FileExplorer.tsx',
    contains: [
      "import { useExplorerPanelOpen } from '@/passero/bot-page/bot-page-state'",
      'const rightSidebarOpen = useExplorerPanelOpen()'
    ],
    why: "The explorer also shows on a bot page's Files tab, where the right sidebar may be closed; it loads its tree while it shows there.",
    onConflict:
      "Keep upstream's version, then read the explorer's open state from useExplorerPanelOpen() wherever upstream reads rightSidebarOpen for it."
  },
  {
    file: 'src/renderer/src/components/right-sidebar/file-explorer/watching/useFileExplorerWatch.ts',
    contains: [
      "import { useExplorerPanelOpen } from '@/passero/bot-page/bot-page-state'",
      'const rightSidebarOpen = useExplorerPanelOpen()'
    ],
    why: "The explorer on a bot page's Files tab watches its tree while it shows, as it does in an open right sidebar.",
    onConflict:
      "Keep upstream's version, then read the open state from useExplorerPanelOpen() where upstream reads rightSidebarOpen."
  },
  {
    file: 'src/renderer/src/components/right-sidebar/file-explorer/selection/useFileExplorerKeys.ts',
    contains: [
      "import { useExplorerPanelOpen, useExplorerPanelTab } from '@/passero/bot-page/bot-page-state'",
      'const rightSidebarOpen = useExplorerPanelOpen()',
      'const rightSidebarTab = useExplorerPanelTab()'
    ],
    why: "The explorer's keys work on a bot page's Files tab, as in the right sidebar's Explorer.",
    onConflict:
      "Keep upstream's version, then read the open state and tab from useExplorerPanelOpen() and useExplorerPanelTab() where upstream reads rightSidebarOpen and rightSidebarTab."
  },
  {
    file: 'src/renderer/src/attention/agent-auto-ack-targets.ts',
    contains: [
      "import { isTabGroupCoveredByBotPage } from '@/passero/bot-page/bot-page-store'",
      'if (isTabGroupCoveredByBotPage(worktreeId, groupId)) {'
    ],
    why: "A bot page's open panel covers its chat, so a turn that finishes under it is not on screen: it stays unread and is not auto-acknowledged.",
    onConflict:
      "Keep upstream's version, then skip a group for which isTabGroupCoveredByBotPage(worktreeId, groupId) is true at the top of the loop over groupIds in resolveWorkspaceAutoAckTargets, and import it."
  },
  {
    file: 'src/renderer/src/components/tab-group/panel/TabGroupHeaderStrip.tsx',
    contains: [
      "import { useRightSidebarShown } from '@/passero/bot-page/right-sidebar-on-bot-page'",
      'const rightSidebarOpen = useRightSidebarShown()'
    ],
    why: "The strip leaves room for the closed right sidebar's toggle and the window controls. On a bot page with no right sidebar tab the sidebar draws nothing even while open (upstream's bot panel memory still opens it), so the strip asks whether it is drawn, not whether it is open.",
    onConflict:
      "Keep upstream's version, then read rightSidebarOpen in TabGroupHeaderStrip from useRightSidebarShown() (imported from '@/passero/bot-page/right-sidebar-on-bot-page') instead of the store."
  },
  {
    file: 'src/renderer/src/components/bots/people/TeammateViewingRow.tsx',
    contains: [
      "import { useRightSidebarShown } from '@/passero/bot-page/right-sidebar-on-bot-page'",
      'const rightSidebarOpen = useRightSidebarShown()'
    ],
    why: 'The teammate-viewing row leaves the same room for the window controls as the tab strip, by whether the right sidebar is drawn.',
    onConflict:
      "Keep upstream's version, then read rightSidebarOpen in TeammateViewingRow from useRightSidebarShown() instead of the store."
  },
  {
    file: 'src/renderer/src/components/native-chat/composer/focus/native-chat-composer-focus-intent.ts',
    contains: [
      "import { closeBotPageTabOverChat } from '@/passero/bot-page/bot-page-store'",
      'closeBotPageTabOverChat(tabId)'
    ],
    why: "Reopening the chat a bot page's open panel covers (its row in the Chats panel or the left sidebar) only asks for that chat's composer, since its tab is already active; that request takes the panel away so the chat shows. A composer that focuses itself on reveal does not go through here, so it never closes the panel.",
    onConflict:
      "Keep upstream's version, then call closeBotPageTabOverChat(tabId) in requestNativeChatComposerFocus right after the onlyIfFocusUnclaimed early return, and import it."
  }
]
