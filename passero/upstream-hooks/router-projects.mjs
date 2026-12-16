export const HOOKS = [
  {
    file: 'src/renderer/src/App.tsx',
    contains: [
      "import { installHome } from './passero/projects/install'",
      'const disposeHome = installHome()'
    ],
    why: 'A Router or Project page ends when the user picks a workspace the page does not own (installHomeRouteGuard), and the UI check reaches the page data through window.__passeroHome.',
    onConflict:
      "Keep upstream's version, then put the import back after the bot-page-state import and call installHome() once at module level after installBotPageRouting(), passing its dispose to import.meta.hot?.dispose."
  },
  {
    file: 'src/renderer/src/components/tab-group/panel/TabGroupHeaderStrip.tsx',
    contains: [
      "import { HomeTabStrip, useWithoutPageTabs } from '@/passero/projects/HomeTabStrip'",
      'const model = useWithoutPageTabs(useTabGroupWorkspaceModel({ groupId, worktreeId }), worktreeId)',
      '<HomeTabStrip worktreeId={worktreeId} groupId={groupId} />'
    ],
    why: "On a Router or Project page the first tabs are the page's own: the Router's or Lead's conversation and each open Worker, whatever workspace they run in. The workspace's own strip leaves those tabs out so they show once; every other tab, the + menu and the tab context menus stay upstream's.",
    onConflict:
      "Keep upstream's version, then wrap the useTabGroupWorkspaceModel(...) result in useWithoutPageTabs(..., worktreeId) and render <HomeTabStrip worktreeId={worktreeId} groupId={groupId} /> right after {leading}, before the tab-strip container."
  },
  {
    file: 'src/renderer/src/app-shell/AppWorkspaceShell.tsx',
    contains: [
      "import { HomePageHost } from '@/passero/projects/HomePageHost'",
      '<HomePageHost />'
    ],
    why: "The Projects list and the Router's first-run setup cover the workspace area like a page, and the New Project and settings dialogs mount once here.",
    onConflict:
      "Keep upstream's version, then render <HomePageHost /> right after <SharedBotPendingPageHost /> inside the content column and import it."
  },
  {
    file: 'src/renderer/src/components/tab-group/TabGroupPanel.tsx',
    contains: [
      "import { HomeGroupChrome } from '@/passero/projects/HomeGroupChrome'",
      '<HomeGroupChrome worktreeId={worktreeId} groupId={groupId} edge="top" />',
      '<HomeGroupChrome worktreeId={worktreeId} groupId={groupId} edge="bottom" />'
    ],
    why: "On a Router or Project page an open Worker's bar (status, title, host, open externally) sits above its pane, and the questions waiting on the user sit under the conversation, the way the prototype docks them above the input. The pane's body shrinks between them, so no line of the terminal or chat is covered.",
    onConflict:
      "Keep upstream's version, then render the top one right after <BotPageTabs .../> (before TabGroupBodyDroppable) and the bottom one right after the group body's closing </div>, as the root's last child."
  },
  {
    file: 'src/renderer/src/components/right-sidebar/RightSidebar.tsx',
    contains: [
      '/* eslint-disable max-lines -- Why: Passero hooks',
      "import { HomeRightSidebar } from '@/passero/projects/HomeRightSidebar'",
      'className="relative flex flex-col flex-1 min-w-0 bg-app-canvas overflow-hidden"',
      '{rightSidebarOpen ? <HomeRightSidebar trailing={closeButton} /> : null}'
    ],
    why: "On a Router or Project page the open right sidebar shows the page's own panel (事项, 聊天, 连接器, 文件) over the workspace's tabs, with the sidebar's own close and toggle buttons at the end of its tab row. The workspace's tabs come back as soon as the page is left.",
    onConflict:
      "Keep upstream's version, then make the panel column (data-right-sidebar-panel-column) relative and render {rightSidebarOpen ? <HomeRightSidebar trailing={closeButton} /> : null} as its first child. Keep the max-lines disable on line 1 while the file is over 400 counted lines."
  }
]
