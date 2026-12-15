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
    contains: [
      "import { BotPageTabs } from '@/passero/bot-page/BotPageTabs'",
      '<BotPageTabs'
    ],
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
    file: 'src/renderer/src/components/bots/use-bot-panel-memory.ts',
    contains: [
      "import { BOT_PANELS_START_CLOSED } from '@/passero/bot-page/right-sidebar-on-bot-page'",
      'const step = botPanelStep(last.current, current, beforeBots, BOT_PANELS_START_CLOSED)'
    ],
    why: "Upstream opens the right sidebar on entering a bot page to show its tabs. Those tabs are on the page now, so entering a bot page closes the sidebar instead (leaving puts back the state from before, as upstream does); otherwise a plugin tab would open by itself, or an empty sidebar would keep the tab strip from reserving the window controls' width.",
    onConflict:
      "Keep upstream's version, then pass BOT_PANELS_START_CLOSED (imported from '@/passero/bot-page/right-sidebar-on-bot-page') as botPanelStep's closed-bots argument in useBotPanelMemory instead of readClosed()."
  },
  {
    file: 'src/renderer/src/attention/agent-auto-ack-targets.ts',
    contains: [
      "import { isTabGroupCoveredByBotPage } from '@/passero/bot-page/bot-page-state'",
      'if (isTabGroupCoveredByBotPage(worktreeId, groupId)) {'
    ],
    why: "A bot page's open panel covers its chat, so a turn that finishes under it is not on screen: it stays unread and is not auto-acknowledged.",
    onConflict:
      "Keep upstream's version, then skip a group for which isTabGroupCoveredByBotPage(worktreeId, groupId) is true at the top of the loop over groupIds in resolveWorkspaceAutoAckTargets, and import it."
  }
]
