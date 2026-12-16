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
      '<HomeTabStrip worktreeId={worktreeId} groupId={groupId} />',
      "import { HomeStripActions } from '@/passero/projects/HomeStripActions'",
      '<HomeStripActions worktreeId={worktreeId} groupId={groupId} />'
    ],
    why: "On a Router or Project page the first tabs are the page's own: the Router's or Lead's conversation and each open Worker, whatever workspace they run in. The workspace's own strip leaves those tabs out so they show once; every other tab, the + menu and the tab context menus stay upstream's.",
    onConflict:
      "Keep upstream's version, then wrap the useTabGroupWorkspaceModel(...) result in useWithoutPageTabs(..., worktreeId) and render <HomeTabStrip worktreeId={worktreeId} groupId={groupId} /> right after {leading}, before the tab-strip container, and <HomeStripActions worktreeId={worktreeId} groupId={groupId} /> right before <TabGroupStripActions (the page's settings gear sits left of the pane's own ⋯)."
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
    file: 'src/renderer/src/components/sidebar/worktree-list/listing/use-window-list-model.ts',
    contains: [
      "import { useWithoutHomeFolders } from '@/passero/projects/home-folders'",
      'useWithoutHomeFolders(\n    folderWorkspaces,\n    args.projectGroups,\n    repos\n  )',
      'folderWorkspaces: homeFreeFolders,',
      'projectGroups: homeFreeGroups'
    ],
    why: "The Router's and each Lead's folder workspace already show as the Router and Projects rows, so the 仓库 list leaves out exactly those workspaces (by id, from the Home record), and their group only once nothing else is in it. The Home repo itself stays listed as a repo.",
    onConflict:
      "Keep upstream's version, then pass the folder workspaces and project groups through useWithoutHomeFolders(folderWorkspaces, args.projectGroups, repos) before scopeFolderWorkspacesForProjectWindow, and use the two lists it returns (folders, groups) there."
  },
  {
    file: 'src/main/startup/main-process-ipc-bootstrap.ts',
    contains: [
      "import { registerPasseroHomeHost } from '../passero/home-host'",
      'export function registerMainProcessIpcHandlers(): void {\n  registerPasseroHomeHost()'
    ],
    why: "A Home needs three things the renderer's file bridge does not reach: CLAUDE.md files in the folders above the Home, the .claude/skills link to .agents/skills, and an agent's --version before a Claude Router or Lead starts. src/main/passero/home-host.ts answers them over IPC.",
    onConflict:
      "Keep upstream's version, then import registerPasseroHomeHost and call it first in registerMainProcessIpcHandlers."
  },
  {
    file: 'src/preload/api-types.ts',
    contains: [
      "import type { PasseroHomeApi } from './api/passero/passero-home-bridge'",
      '  passeroHome: PasseroHomeApi'
    ],
    why: 'Types window.api.passeroHome, the bridge to src/main/passero/home-host.ts.',
    onConflict: "Keep upstream's version, then add passeroHome: PasseroHomeApi to PreloadApi."
  },
  {
    file: 'src/preload/index.ts',
    contains: [
      "import { passeroHomeApi } from './api/passero/passero-home-bridge'",
      '  passeroHome: passeroHomeApi'
    ],
    why: 'Exposes window.api.passeroHome, the bridge to src/main/passero/home-host.ts.',
    onConflict: "Keep upstream's version, then add passeroHome: passeroHomeApi to the api object."
  },
  {
    file: 'src/renderer/src/lib/workspace/activation/reveal-terminal-pane.ts',
    contains: [
      'opts?: { revealInSidebar?: boolean }',
      'target.executionHostId ? { executionHostId: target.executionHostId, ...opts } : opts'
    ],
    why: "A Router or Project page reveals its conversation or Worker terminal without unfolding the repo in the sidebar: the page stands for the sidebar's Router or Project row.",
    onConflict:
      "Keep upstream's version, then give revealTerminalPane a second optional parameter opts?: { revealInSidebar?: boolean } and pass it on to activateAndRevealWorkspace with the execution host id, or alone when there is none."
  }
]
