/* eslint-disable max-lines -- Why: one entry per Passero hook in an upstream file, so the list grows with every such change. */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url))

const HOOKS = [
  {
    file: 'src/renderer/src/components/sidebar/worktree-list/rows/SectionHeader.tsx',
    contains: [
      "import { ProjectFolderIcon } from '@/passero/sidebar/ProjectFolderIcon'",
      'isRepoHeader ? (',
      '<ProjectFolderIcon open={canToggle && !isHeaderCollapsed} />'
    ],
    why: 'Project rows show a folder that is open while their rows show, instead of the repo mark. Project group headers keep their own icon.',
    onConflict:
      "Keep upstream's version, then put the ProjectFolderIcon branch back in front of its glyph for repo headers only. The glyph box no longer draws RepoMark or RepoIconGlyph because project rows never reach it, so upstream edits to those branches resolve by keeping them removed. If upstream renames canToggle or isHeaderCollapsed, pass the value that is true when the header has rows under it and is not collapsed."
  },
  {
    file: 'src/renderer/src/components/sidebar/hidden-projects/HiddenProjectsSectionSurface.tsx',
    contains: [
      "import { ProjectFolderIcon } from '@/passero/sidebar/ProjectFolderIcon'",
      '<ProjectFolderIcon open={false} />'
    ],
    why: 'Hidden project rows show a closed folder instead of the repo mark.',
    onConflict:
      "Keep upstream's version, then put <ProjectFolderIcon open={false} /> back where the row draws RepoMark, and drop the RepoMark import if nothing else uses it."
  },
  {
    file: 'src/renderer/src/assets/main.css',
    contains: ["@import '../passero/theme/passero-dark.css';"],
    why: "Loads the Passero dark palette (src/renderer/src/passero/theme/passero-dark.css) for every renderer entry and the component fixtures. Its :root.dark:not([data-plugin-app-theme]) selector outranks the .dark rules main.css declares after the import and steps aside under plugin and Match Terminal themes, so those paint over main.css's dark fallbacks exactly as in Orca.",
    onConflict:
      "Keep upstream's version, then put the import back right after the last @import of a stylesheet. If upstream adds a dark token that a Passero surface should paint, set it in passero-dark.css, not here."
  },
  {
    file: 'src/renderer/src/app-shell/appearance/document-theme.ts',
    contains: ["root.toggleAttribute?.('data-plugin-app-theme', true)"],
    why: 'passero-dark.css steps aside under data-plugin-app-theme, so the plugin contrast check must read the built-in colors with that attribute on; otherwise it judges Passero colors while main.css colors paint.',
    onConflict:
      "Keep upstream's version, then turn data-plugin-app-theme on again right after paintPluginTokens clears the previous theme and before it reads the built-in colors."
  },
  {
    file: 'src/shared/terminal-themes/defaults.ts',
    contains: ["background: '#1e1e1e'", "cursorAccent: '#1e1e1e'", "black: '#000000'"],
    why: "The default dark terminal sits on the same #1e1e1e as Passero's main area, so terminals and chat read as one surface.",
    onConflict:
      "Keep upstream's version of the Ghostty Default Style Dark palette, then set its background and cursorAccent back to #1e1e1e and its black to #000000, which stays visible on that background. If upstream renames or replaces the default dark theme, do the same to the new default."
  },
  {
    file: 'src/main/runtime/client/settings/runtime-client-settings-terminal-themes.test.ts',
    contains: ["toBe('#1e1e1e')"],
    why: 'Expects the default dark terminal background Passero sets in src/shared/terminal-themes/defaults.ts.',
    onConflict:
      "Keep upstream's version, then expect the default dark terminal background to be #1e1e1e."
  },
  {
    file: 'src/renderer/src/components/onboarding/onboarding-theme-looks.ts',
    contains: ["background: '#1e1e1e'", "sidebar: '#1b1b1b'", "primary: '#3fb6a8'"],
    why: "The onboarding dark preview shows Passero's dark palette from passero-dark.css.",
    onConflict:
      "Keep upstream's version, then copy background, sidebar, foreground, mutedForeground, border, accent and primary for dark from passero-dark.css into BUILT_IN_CHROME.dark."
  },
  {
    file: 'src/renderer/src/components/onboarding/landing/landing-layout.tsx',
    contains: [
      "import { PasseroMark } from '@/passero/brand/PasseroMark'",
      '<div className="flex items-center gap-4 text-foreground">',
      '<PasseroMark'
    ],
    why: 'The no-workspace landing draws the Passero bird as lines in the text color, on the same row as its heading and with no tile behind it.',
    onConflict:
      "Keep upstream's version, then replace the tile and logo image in LandingBrand with one row holding PasseroMark (size-10, labeled with the logo alt text) and the heading, and drop the logo import."
  },
  {
    file: 'src/renderer/src/components/onboarding/OnboardingFlow.tsx',
    contains: [
      "import { PasseroMark } from '@/passero/brand/PasseroMark'",
      '<PasseroMark className="size-7" />'
    ],
    why: 'The onboarding header draws the Passero bird as lines in the text color, not the logo image.',
    onConflict:
      "Keep upstream's version, then draw PasseroMark with the same classes where it draws resources/logo.svg, and drop the logo import."
  },
  {
    file: 'src/renderer/src/components/sidebar/chrome/HelpMenuItems.tsx',
    contains: [
      "import { PasseroMark } from '@/passero/brand/PasseroMark'",
      '<PasseroMark className="size-3.5 opacity-55" />'
    ],
    why: 'The Milestones help menu item draws the Passero bird as lines in the text color, not the logo image.',
    onConflict:
      "Keep upstream's version, then draw PasseroMark with the same classes where it draws resources/logo.svg, and drop the logo import."
  },
  {
    file: 'src/renderer/src/app-shell/chrome/TitlebarLeftControls.tsx',
    contains: [
      "import { PasseroMark } from '@/passero/brand/PasseroMark'",
      '<PasseroMark className="ml-2.5 mr-1 size-4 opacity-75" />'
    ],
    why: 'The Windows and Linux titlebar draws the Passero bird as lines in the text color, not the logo image.',
    onConflict:
      "Keep upstream's version, then draw PasseroMark with the same classes where it draws resources/logo.svg, and drop the logo import."
  },
  {
    file: 'src/renderer/src/components/settings/page/orca-logo-settings-icon.tsx',
    contains: [
      "import { PasseroMark } from '@/passero/brand/PasseroMark'",
      '<PasseroMark className={className} />'
    ],
    why: 'The settings nav icon draws the Passero bird as lines in the text color, not the logo image.',
    onConflict:
      "Keep upstream's version, then draw PasseroMark with the same classes where it draws resources/logo.svg, and drop the logo import."
  },
  {
    file: 'src/renderer/src/App.tsx',
    contains: [
      "import { installAppRailRemoval } from './passero/sidebar/app-rail-removal'",
      'const disposeAppRailRemoval = installAppRailRemoval()'
    ],
    why: 'Passero has no app rail. installAppRailRemoval reads a saved experimentalAppRail as off in the renderer store, so the sidebar keeps Tasks, Automations and the other pages. Unit tests that set the rail on without App still test the rail; the e2e suite tests/e2e/layout/rail-page-workbench needs the rail and fails in Passero.',
    onConflict:
      "Keep upstream's version, then put the import back after the store import and call installAppRailRemoval() once at module level, keeping its dispose for hot reload."
  },
  {
    file: 'src/renderer/src/App.tsx',
    contains: [
      "import { installRightSidebarClosedOnce } from './passero/right-sidebar/right-sidebar-closed-once'",
      'const disposeRightSidebarClosedOnce = installRightSidebarClosedOnce()'
    ],
    why: 'Passero opens with the right sidebar closed. installRightSidebarClosedOnce closes it once for profiles saved while the old default kept it open, then remembers that in localStorage so the user can open it again.',
    onConflict:
      "Keep upstream's version, then put the import back after the app-rail-removal import and call installRightSidebarClosedOnce() once at module level next to installAppRailRemoval, keeping its dispose for hot reload."
  },
  {
    file: 'src/shared/orca-profiles/constants.ts',
    contains: ['rightSidebarOpen: false,', 'rightSidebarWidth: 300,'],
    why: "New profiles start with the right sidebar closed and, once opened, at the prototype's 300 px width.",
    onConflict:
      "Keep upstream's version, then set rightSidebarOpen to false and rightSidebarWidth to 300 in getDefaultUIState."
  },
  {
    file: 'src/renderer/src/components/settings/advanced/ExperimentalPane.tsx',
    contains: ['<EphemeralVmsExperimentalSetting'],
    absent: ['<AppRailExperimentalSetting', '<ActivityCenterExperimentalSetting'],
    why: 'The App rail and Activity Center switches are gone: the rail is removed, and Activity Center needs it (its switch turns the rail on).',
    onConflict:
      "Keep upstream's version, then delete the AppRailExperimentalSetting and ActivityCenterExperimentalSetting rows, their search consts and their imports."
  },
  {
    file: 'src/renderer/src/components/settings/advanced/experimental-search.ts',
    contains: [
      "new Set(['appRail', 'activityCenter'])",
      '!PASSERO_REMOVED_EXPERIMENT_KEYS.has(key)'
    ],
    why: 'Settings search must not list the removed App rail and Activity Center switches.',
    onConflict:
      "Keep upstream's version, then filter the appRail and activityCenter keys out of getAvailableExperimentalSearchEntries again."
  },
  {
    file: 'src/renderer/src/components/bots/SidebarBotsEmptyState.tsx',
    contains: ['<Button type="button" size="xs" variant="outline" onClick={onNewBot}>'],
    why: 'New bot in the empty Bots card is a plain button, as in the prototype; the teal primary is kept for the main action of a page.',
    onConflict: 'Keep upstream\'s version, then give the New bot button variant="outline".'
  },
  {
    file: 'src/renderer/src/components/sidebar/chrome/SidebarNav.tsx',
    contains: [
      "import { NewSessionNavRow } from '@/passero/sidebar/NewSessionNavRow'",
      '<NewSessionNavRow />',
      'className="group flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] font-medium tracking-tight text-worktree-sidebar-foreground/60'
    ],
    why: 'The sidebar list starts with New session, then Search as a plain row like Tasks and Automations (no filled pill). Row text strength comes from src/renderer/src/passero/sidebar/passero-sidebar.css.',
    onConflict:
      "Keep upstream's version, then render <NewSessionNavRow /> first inside the sidebar-navigation div and drop the background class from the Search button."
  },
  {
    file: 'src/renderer/src/components/sidebar/worktree-list/rows/SectionHeader.tsx',
    contains: [
      "import { ProjectRowActions } from '@/passero/sidebar/ProjectRowActions'",
      '<ProjectRowActions'
    ],
    why: 'A project row shows ⋯ and New chat on hover. ⋯ holds New chat, New workspace…, Reveal in Finder and every project action; it replaces the + (New workspace) button.',
    onConflict:
      "Keep upstream's version, then render ProjectRowActions where upstream renders RepoHeaderProjectActionsMenu and RepoHeaderCreateWorkspaceButton for repo rows, passing the props both took. If upstream adds props to either, pass them through ProjectRowActions."
  },
  {
    file: 'src/renderer/src/components/sidebar/worktree-list/rows/RepoHeaderProjectActionsMenuContent.tsx',
    contains: ['leadingItems?: React.ReactNode', '      {leadingItems}\n'],
    why: "ProjectRowActions puts Passero's items above the project's own actions in the same menu.",
    onConflict:
      "Keep upstream's version, then add the optional leadingItems prop and render it first inside DropdownMenuContent."
  },
  {
    file: 'src/renderer/src/components/sidebar/workspace-card/template/card-element-registry.ts',
    contains: [
      "import { PASSERO_CARD_PARTS } from '@/passero/sidebar/card-parts'",
      '...PASSERO_CARD_PARTS'
    ],
    why: 'Registers the PasseroNewChat card element that default-workspace-card.json names.',
    onConflict:
      "Keep upstream's version, then spread PASSERO_CARD_PARTS last into WORKSPACE_CARD_ELEMENTS."
  },
  {
    file: 'src/renderer/src/components/sidebar/workspace-card/template/default-workspace-card.json',
    contains: ['"el": "PasseroNewChat"', '"line2Agents": "false"'],
    why: "A workspace card's title row ends with New chat on hover, and sessions are listed as rows under the card, so the agent mark stack on the second line is gone.",
    onConflict:
      'Keep upstream\'s version, then add { "el": "PasseroNewChat", "when": "!place.deleteQuickAction && !place.affiliateList && !place.compactLine" } after DeleteQuickAction in the title row and set vars.line2Agents to "false".'
  },
  {
    file: 'src/renderer/src/components/sidebar/workspace-card/activity/worktree-card-agents-expansion-state.ts',
    contains: [
      'compactRootListExpanded: true',
      'state.compactRootListExpanded !== DEFAULT_EXPANSION_STATE.compactRootListExpanded ||'
    ],
    why: "Every card's session list starts open, so the sidebar shows who is running, waiting or done at a glance. A list the user folds is still remembered.",
    onConflict:
      "Keep upstream's version, then default compactRootListExpanded to true and keep a state only when it differs from the default."
  },
  {
    file: 'src/renderer/src/components/sidebar/workspace-card/activity/WorktreeCardAgents.tsx',
    contains: [
      "import { SessionRow, useSessionChildKeys } from '@/passero/sidebar/SessionRow'",
      '<SessionRow',
      'useSessionChildKeys(paneKey, children.keys, Boolean(context.targets))',
      'compact || Boolean(context.targets)',
      'keysToRender={shownChildKeys}'
    ],
    why: "Compact agent rows draw as Passero session rows: the agent's own logo, the title, the prompt cache countdown and one state mark (running, waiting, done). A worker's own chat or terminal is listed as a session beside its parent; a parent's sub-agents are not listed, except while picking a send target.",
    onConflict:
      "Keep upstream's version, then render SessionRow where upstream renders CompactAgentRow with the same props, count compact rows as expanded, and in compact mode render AgentBranches of useSessionChildKeys(paneKey, children.keys, Boolean(context.targets)) instead of the CompactAgentExpansion child list. If upstream adds props to CompactAgentRow, check whether SessionRow needs them."
  },
  {
    file: 'tests/e2e/golden-journeys/golden-github-tasks-clear-search.spec.ts',
    contains: ['[data-contextual-tour-target="sidebar-tasks"]'],
    absent: ['experimentalAppRail: true'],
    why: 'Passero has no app rail, so the journey opens Tasks from its sidebar row.',
    onConflict:
      'Keep upstream\'s version, then open Tasks by clicking [data-contextual-tour-target="sidebar-tasks"] instead of the rail item and do not turn the rail on.'
  },
  {
    file: 'src/renderer/src/components/right-sidebar/ai-vault/panel/AiVaultPanel.tsx',
    contains: [
      'Header = AiVaultPanelHeader,',
      'workspaceStatus',
      "import { usePageGroups, useWorkspaceStatusSessions } from '@/passero/sessions/page-session-lists'",
      'useWorkspaceStatusSessions(\n    sessions,\n    titleFallback,\n    workspaceStatus,\n    getSessionWorktreeInfo\n  )',
      'titleFallback: listedTitleFallback',
      'useAiVaultPanelSessions(listedSessions, listMode, group, {',
      'const shownGroups = usePageGroups(groups, filteredSessions, sessionsPage)',
      'groups={shownGroups}',
      'scanProgress={stripProgress}',
      '{stripProgress && !sessionsPage ? <AiVaultScanProgressStrip {...stripProgress} /> : null}',
      '{sessionsPage\n          ? null',
      '<Header\n        sessions={history}'
    ],
    why: "Passero's All sessions page (src/renderer/src/passero/sessions/AllSessionsPage.tsx) shows this panel with its own header and an Active / Archived split: the header slot takes SessionsPageHeader, and workspaceStatus keeps only sessions whose workspace is archived, or only the others.",
    onConflict:
      "Keep upstream's version, then take a Header prop that defaults to AiVaultPanelHeader and render <Header sessions={history} … /> where the panel renders its header. Filter the sessions and titleFallback handed to useAiVaultPanelSessions through useWorkspaceStatusSessions. With sessionsPage, hand the scan status to the Header instead of rendering the scan strip, leave out the count-and-sort bar (the page header's view menu sorts), and pass the list usePageGroups returns as groups."
  },
  {
    file: 'src/renderer/src/components/right-sidebar/ai-vault/panel/AiVaultPanelHeader.tsx',
    contains: [
      'export type AiVaultPanelHeaderProps = {',
      'sessions?: readonly AiVaultSession[]',
      'scanProgress?: ComponentProps<typeof AiVaultScanProgressStrip> | null'
    ],
    why: "Passero's SessionsPageHeader takes the same props as this header, plus the scanned sessions for its per-agent filter buttons, and the scan status that the page shows from its refresh button.",
    onConflict:
      "Keep upstream's version, then export the props type again and keep the optional sessions prop. If upstream adds a prop, check whether SessionsPageHeader should show it."
  },
  {
    file: 'src/renderer/src/components/right-sidebar/ai-vault/scope/ai-vault-panel-handle.ts',
    contains: [
      'Header?: ComponentType<AiVaultPanelHeaderProps>',
      "workspaceStatus?: 'active' | 'archived'",
      'setScope: changeScope',
      'sessionsPage?: { ungrouped: boolean }'
    ],
    why: "The panel props Passero's All sessions page sets (see the AiVaultPanel.tsx entry).",
    onConflict:
      "Keep upstream's version, then add the Header, workspaceStatus and sessionsPage props and the handle's setScope back."
  },
  {
    file: 'src/renderer/src/components/right-sidebar/ai-vault/session-list/AiVaultSessionSubagents.tsx',
    contains: [
      'onOpenLog?: (session: AiVaultSession) => void',
      'if (resume?.onOpenLog) {\n                resume.onOpenLog(session)'
    ],
    why: "On the All sessions page a sub-agent's View Log opens the log and then shows the workspace it opened in; SessionPageRow passes that through the sub-agent actions.",
    onConflict:
      "Keep upstream's version, then add the optional onOpenLog to AiVaultSubagentResumeActions and call it from the sub-agent View Log button when it is set, falling back to openAiVaultSessionLogInOrca."
  },
  {
    file: 'src/renderer/src/components/right-sidebar/ai-vault/session-list/AiVaultVirtualRow.tsx',
    contains: [
      "import { SessionRowSwitch } from '@/passero/sessions/SessionRowSwitch'",
      '<SessionRowSwitch\n          session={row.session}'
    ],
    why: "The All sessions page draws each session with Passero's SessionPageRow (src/renderer/src/passero/sessions/SessionPageRow.tsx), laid out like the prototype; the sidebar and the /resume dialog keep VaultSessionRow.",
    onConflict:
      "Keep upstream's version, then render SessionRowSwitch where the row renders VaultSessionRow, with the same props, and drop the VaultSessionRow import; SessionRowSwitch picks SessionPageRow on the page and VaultSessionRow elsewhere. If upstream adds props to VaultSessionRow, check whether SessionPageRow should use them."
  },
  {
    file: 'src/renderer/src/app-shell/AppWorkspaceShell.tsx',
    contains: [
      "const AllSessionsPage = lazy(() => import('@/passero/sessions/AllSessionsPage'))",
      "{activeView === 'sessions' ? <AllSessionsPage /> : null}"
    ],
    why: "Shows Passero's All sessions page, which replaces the right sidebar's Agents (session history) tab, when the main area's view is 'sessions'.",
    onConflict:
      "Keep upstream's version, then render AllSessionsPage for activeView 'sessions' next to the other pages."
  },
  {
    file: 'src/shared/ui-chrome/ui-chrome-types.ts',
    contains: ["  | 'mobile'\n  | 'sessions'"],
    why: "'sessions' is the main-area view of Passero's All sessions page.",
    onConflict: "Keep upstream's version and add 'sessions' to TopLevelView again."
  },
  {
    file: 'src/shared/ui-chrome/top-level-view.ts',
    contains: ['sessions: true'],
    why: "Persisted and IPC views accept Passero's 'sessions' view.",
    onConflict: "Keep upstream's version and add sessions: true to the lookup again."
  },
  {
    file: 'src/shared/rpc-contract/client-ui/client-ui-params.ts',
    contains: ["'mobile',\n      'sessions'"],
    why: "Paired clients can send Passero's 'sessions' view.",
    onConflict: "Keep upstream's version and add 'sessions' to TopLevelViewSchema again."
  },
  {
    file: 'src/renderer/src/store/slices/ui/ui-slice-contract-core.ts',
    contains: ["  | 'mobile'\n  | 'sessions'"],
    why: "Settings and the other pages can return to Passero's 'sessions' view.",
    onConflict: "Keep upstream's version and add 'sessions' to UiViewHistory again."
  },
  {
    file: 'src/renderer/src/components/right-sidebar/visibility/right-sidebar-visibility.ts',
    contains: ["'plugins',\n  'sessions'"],
    why: 'The All sessions page fills the main area with no right sidebar, like the other pages.',
    onConflict:
      "Keep upstream's version and add 'sessions' to RIGHT_SIDEBAR_SUPPRESSED_VIEWS again."
  },
  {
    file: 'src/renderer/src/components/right-sidebar/activity-bar/right-sidebar-default-activity-items.ts',
    contains: ["id: 'workspaces'"],
    absent: ["id: 'vault'"],
    why: "Session history moved from the right sidebar's Agents tab to the sidebar's Recent list and the All sessions page.",
    onConflict:
      "Keep upstream's version, then remove the 'vault' item and its AgentSessionHistoryIcon import."
  },
  {
    file: 'src/renderer/src/components/right-sidebar/RightSidebar.tsx',
    contains: [
      "import { usePasseroRightSidebarItems } from '@/passero/right-sidebar/use-passero-right-sidebar-items'",
      'visibleItems: upstreamItems,',
      'const availableItems = usePasseroRightSidebarItems(upstreamItems, isBotPage)',
      "import { RightSidebarMoreMenu } from '@/passero/right-sidebar/RightSidebarMoreMenu'",
      'items={hiddenActiveItem ? [hiddenActiveItem] : []}',
      '        measureTabTitle,\n        hasDesktopWindowChrome\n      ),'
    ],
    absent: ['<TopActivityOverflowMenu'],
    why: "Outside bot pages the tabs show as in the prototype: Source Control first with a FileDiff icon and a changed-file count, Explorer as a closed folder, the chat workers tab as people. New plugin tabs start unpinned (in activityBarHidden) until picked from the More menu. The side layout always shows Passero's More menu, so plugins can be pinned there too, and the top strip's overflow math reserves More's width only where More sits inside the measured strip (the Windows and Linux card strip).",
    onConflict:
      "Keep upstream's version, then rename the visibleItems that useRightSidebarActivityItems returns to upstreamItems and pass it through usePasseroRightSidebarItems(upstreamItems, isBotPage) into availableItems, before anything reads availableItems. In the side activity bar render RightSidebarMoreMenu unconditionally where upstream renders TopActivityOverflowMenu for hiddenActiveItem, with items set to the hidden active item or none. Pass hasDesktopWindowChrome as getTopActivityBarLayout's reserveMore argument and drop hiddenActiveItem from that memo's dependencies."
  },
  {
    file: 'src/renderer/src/components/right-sidebar/activity-bar/right-sidebar-top-activity-bar.tsx',
    contains: [
      "import { RightSidebarMoreMenu } from '@/passero/right-sidebar/RightSidebarMoreMenu'",
      '  const overflowMenu = (\n    <RightSidebarMoreMenu',
      '              {overflowMenu}\n              {closeButton}'
    ],
    absent: ['<TopActivityOverflowMenu'],
    why: "Passero's More menu (src/renderer/src/passero/right-sidebar/RightSidebarMoreMenu.tsx) is always in the top strip: it lists overflowed tabs, every plugin tab to pin or unpin, and Manage plugins. On the Mac it sits in the titlebar's right-hand group just left of the sidebar toggle; on Windows and Linux it stays at the end of the card strip.",
    onConflict:
      "Keep upstream's version, then build overflowMenu from RightSidebarMoreMenu with the same props upstream gives TopActivityOverflowMenu and without the overflowItems.length check. In the branch without desktop window chrome, move {overflowMenu} out of the measured strip into the right-hand div, right before {closeButton}; leave it at the end of the card strip in the desktop-chrome branch."
  },
  {
    file: 'src/renderer/src/store/slices/right-sidebar/right-sidebar-route.ts',
    contains: ["if (tab === 'search' || tab === 'vault') {"],
    why: "A saved or requested 'vault' tab opens Files, since the right sidebar has no Agents tab in Passero.",
    onConflict:
      "Keep upstream's version, then map 'vault' to the Files tab where 'search' is mapped, and leave it out of the list of tabs kept as they are."
  },
  {
    file: 'src/renderer/src/store/slices/right-sidebar/right-sidebar-state.ts',
    contains: ["activeView: 'sessions',\n        previousViewBeforeSettings: 'sessions',"],
    why: "Settings' session search and the session search tip open the All sessions page, which takes the focus request and searches all sessions. Settings closes itself right after, so its return view is the page too.",
    onConflict:
      "Keep upstream's version, then make showAiVaultSearch set activeView and previousViewBeforeSettings to 'sessions' and aiVaultSearchFocusRequested, instead of opening the right sidebar."
  },
  {
    file: 'src/renderer/src/components/sidebar/index.tsx',
    contains: [
      "/* eslint-disable max-lines -- Why: Passero's Recent list adds two lines",
      "import { RecentSessions } from '@/passero/sessions/RecentSessions'",
      "{sidebarBody === 'agents' ? null : <RecentSessions />}"
    ],
    why: "The sidebar ends with Passero's Recent list: the newest sessions, then View all for the All sessions page.",
    onConflict:
      "Keep upstream's version, then render <RecentSessions /> last in the sidebar's scrolling content, after the projects and bots sections, except in the agents inbox body. Keep the max-lines disable on line 1 while the file is over 400 counted lines; delete it from here and from the file once upstream makes room."
  },
  {
    file: 'src/renderer/src/components/app-rail/app-rail-navigation.ts',
    contains: ["Exclude<UISlice['activeView'], 'terminal' | 'sessions'>", "view !== 'sessions'"],
    why: "The All sessions page has no close action of its own, so leaving every page for the terminal skips it and lands on the setActiveView('terminal') fallback.",
    onConflict:
      "Keep upstream's version, then leave 'sessions' out of CLOSE_PAGE's keys and stop the close loop on it, so the existing fallback sets the terminal view."
  },
  {
    file: 'src/renderer/src/components/right-sidebar/activity-bar/activity-bar-arrangement.test.ts',
    contains: ["['explorer', 'workspaces', 'pr-checks', 'source-control', 'plugin:test/panel']"],
    why: "Three expectations built from the production default tabs follow Passero's defaults, which have no 'vault' tab: a newly shown tab now lands after Explorer, its nearest saved predecessor. The saved orders still hold 'vault' and show a stale id is skipped.",
    onConflict:
      "Keep upstream's version, then rerun the test and set the expectations built from getDefaultRightSidebarActivityItems to what arrangeActivityItems returns without 'vault'; leave the saved orders as they are."
  },
  {
    file: 'src/renderer/src/components/right-sidebar/activity-bar/activity-bar-overflow-menu.test.tsx',
    contains: ["it('focuses the neighbouring overflow item after hiding from the menu'"],
    absent: [
      "it('focuses the neighbouring tab when hiding the last overflowed plugin removes More'"
    ],
    why: "Passero's More menu stays in the top strip with every plugin tab listed, so hiding the last overflowed plugin no longer removes More. The test that expected that is deleted, with the imports only it used.",
    onConflict:
      "Keep upstream's version, then delete the test named in absent again and any import left unused by it."
  },
  {
    file: 'src/renderer/src/components/settings/session-history/SessionHistorySettingsPane.tsx',
    contains: ["t('sessionHistory.settings.openInSidebar', 'Open All sessions')"],
    why: "The row's inline English default matches en.json, which now names the All sessions page this button opens.",
    onConflict:
      "Keep upstream's version, then set the openInSidebar fallback back to 'Open All sessions'."
  },
  {
    file: 'src/renderer/src/i18n/locales/en.json',
    contains: [
      '"passero": {',
      '"newSession": "New session"',
      '"title": "All sessions"',
      '"openInSidebar": "Open All sessions"',
      '"removeFromTabBar": "Remove from tab bar"'
    ],
    absent: ['"aiVaultSessionHistory"'],
    why: 'Strings for the Passero sidebar, All sessions page and right sidebar (passero.sidebar.*, passero.sessions.*, passero.rightSidebar.*); the Settings label sessionHistory.settings.openInSidebar names the page it now opens.',
    onConflict:
      "Keep upstream's version, add the passero block back at the end, and set sessionHistory.settings.openInSidebar back to the All sessions wording."
  },
  {
    file: 'src/renderer/src/i18n/locales/zh-Hant.json',
    contains: [
      '"newSession": "新會話"',
      '"newChat": "新對話"',
      '"title": "全部會話"',
      '"openInSidebar": "打開全部會話"',
      '"removeFromTabBar": "從標籤列移除"'
    ],
    absent: ['"aiVaultSessionHistory"'],
    why: 'Traditional Chinese strings for the Passero sidebar, All sessions page and right sidebar (passero.sidebar.*, passero.sessions.*, passero.rightSidebar.*); the Settings label sessionHistory.settings.openInSidebar names the page it now opens.',
    onConflict:
      "Keep upstream's version, add the passero block back at the end, and set sessionHistory.settings.openInSidebar back to the All sessions wording."
  },
  {
    file: 'src/renderer/src/i18n/locales/zh.json',
    contains: [
      '"newSession": "新会话"',
      '"newChat": "新对话"',
      '"title": "全部会话"',
      '"openInSidebar": "打开全部会话"',
      '"removeFromTabBar": "从标签栏移除"'
    ],
    absent: ['"aiVaultSessionHistory"'],
    why: 'Chinese strings for the Passero sidebar, All sessions page and right sidebar (passero.sidebar.*, passero.sessions.*, passero.rightSidebar.*); the Settings label sessionHistory.settings.openInSidebar names the page it now opens.',
    onConflict:
      "Keep upstream's version, add the passero block back at the end, and set sessionHistory.settings.openInSidebar back to the All sessions wording."
  },
  ...Object.entries({
    de: 'Alle Sitzungen öffnen',
    es: 'Abrir todas las sesiones',
    fr: 'Ouvrir toutes les sessions',
    ja: 'すべてのセッションを開く',
    ko: '모든 세션 열기',
    pt: 'Abrir todas as sessões',
    ru: 'Открыть все сеансы',
    tr: 'Tüm oturumları aç'
  }).map(([locale, openAllSessions]) => ({
    file: `src/renderer/src/i18n/locales/${locale}.json`,
    contains: [`"openInSidebar": "${openAllSessions}"`],
    absent: ['"aiVaultSessionHistory"'],
    why: "Settings' sessionHistory.settings.openInSidebar names the All sessions page it now opens, and the Agents tab title aiVaultSessionHistory is gone with the tab.",
    onConflict:
      "Keep upstream's version, set openInSidebar back to this translation of Open All sessions, and delete aiVaultSessionHistory again."
  })),
  {
    file: 'src/renderer/src/lib/workspace/activation/initial-surface/worktree-initial-terminal-seeding.ts',
    contains: [
      "import { passeroKeepsEmptyWorkspaces } from '@/passero/home/empty-workspace-policy'",
      'passeroKeepsEmptyWorkspaces() &&',
      '!defaultTabs?.tabs.length'
    ],
    why: 'On desktop, a plain user open of an empty workspace (sidebar, keyboard, palette) no longer seeds a bare terminal or the default agent chat; the workspace shows the new chat page. Startup, setup, issue commands and default tabs still open, and creates that chose Blank Terminal keep their terminal because they do not pass seedUserDefaultSurface.',
    onConflict:
      "Keep upstream's version, then put !(opts?.seedUserDefaultSurface === true && passeroKeepsEmptyWorkspaces() && !defaultTabs?.tabs.length) first in shouldAutoCreate. If upstream renames seedUserDefaultSurface, gate on whatever marks a deliberate user open with no surface choice."
  },
  {
    file: 'src/renderer/src/components/terminal/workspace-mounting/use-terminal-startup-activation.ts',
    contains: [
      "import { passeroKeepsEmptyWorkspaces } from '@/passero/home/empty-workspace-policy'",
      '!passeroKeepsEmptyWorkspaces() &&'
    ],
    why: 'On desktop, an empty workspace that is active at startup shows the new chat page instead of getting a default terminal.',
    onConflict:
      "Keep upstream's version, then put !passeroKeepsEmptyWorkspaces() in front of the shouldSeedDefaultSurface check that creates the startup tab."
  },
  {
    file: 'src/renderer/src/lib/workspace/tabs/close/workspace-emptied-reaction.ts',
    contains: [
      "import { passeroKeepsEmptyWorkspaces } from '@/passero/home/empty-workspace-policy'",
      '!passeroKeepsEmptyWorkspaces() &&'
    ],
    why: 'On desktop, closing the last tab keeps the workspace selected so its empty content area shows the new chat page.',
    onConflict:
      "Keep upstream's version, then put !passeroKeepsEmptyWorkspaces() in front of the empty check that calls setActiveWorktree(null)."
  },
  {
    file: 'src/main/browser/guest-lifecycle/input/shortcuts/browser-guest-tab-shortcut.ts',
    contains: ["keybindingMatchesAction('chat.new', input, platform, keybindings)"],
    why: 'Cmd+N (chat.new) is caught in the renderer, so a focused browser page hands it back to the app like a tab shortcut; without this the page swallows it.',
    onConflict:
      "Keep upstream's version, then OR keybindingMatchesAction('chat.new', input, platform, keybindings) onto what matchesGuestTabShortcut returns."
  },
  {
    file: 'src/renderer/src/lib/workspace/creation/worktree-creation-flow-execute.ts',
    contains: [
      "import { notifyPasseroWorkspaceCreated } from '@/passero/home/created-workspaces'",
      'notifyPasseroWorkspaceCreated(creationId, worktree.id, shouldActivateOnCompletion)'
    ],
    why: "Tells the new chat page that the workspace it asked for exists, with its id and whether the user is still looking at it, so the page's first message or command starts there. Cancelled and failed creations never reach this line, nor does a workspace that another window owns: that window opens it.",
    onConflict:
      "Keep upstream's version, then call notifyPasseroWorkspaceCreated(creationId, <created worktree id>, <whether completion activates it>) after the success path's completeWorktreeCreation."
  },
  {
    file: 'src/renderer/src/store/slices/tabs/tabs-empty-workspace.ts',
    contains: [
      "import { passeroKeepsEmptyWorkspaces } from '@/passero/home/empty-workspace-policy'",
      '!passeroKeepsEmptyWorkspaces() &&'
    ],
    why: "On desktop, the store's close actions (terminal, agent and browser tabs) keep an emptied workspace selected instead of landing on the welcome page, so its content area shows the new chat page.",
    onConflict:
      "Keep upstream's version, then put !passeroKeepsEmptyWorkspaces() first in landsOnEmptiedWorktree's condition."
  },
  {
    file: 'src/renderer/src/components/terminal/tab-lifecycle/terminal-tab-actions.ts',
    contains: [
      "import { passeroKeepsEmptyWorkspaces } from '@/passero/home/empty-workspace-policy'",
      '} else if (passeroKeepsEmptyWorkspaces()) {'
    ],
    why: 'On desktop, closing or exiting the last terminal keeps the workspace selected so its empty content area shows the new chat page. An open file or browser tab of the workspace is still picked first.',
    onConflict:
      "Keep upstream's version, then put an empty `else if (passeroKeepsEmptyWorkspaces())` branch in front of the branches that call setActiveWorktree(null) after the last terminal closes."
  },
  {
    file: 'src/renderer/src/app-shell/AppWorkspaceShell.tsx',
    contains: ["const Landing = lazy(() => import('@/passero/home/HomeOrLanding'))"],
    why: 'With no workspace selected the desktop main area shows the Passero new chat page (greeting, composer, project, location, host and model chips) instead of the Orca landing; paired web clients still get Landing through HomeOrLanding.',
    onConflict:
      "Keep upstream's version, then make the lazy Landing import load '@/passero/home/HomeOrLanding' again. If upstream renames the slot, lazy-load HomeOrLanding wherever the no-workspace landing renders."
  },
  {
    file: 'src/renderer/src/components/tab-group/TabGroupPanel.tsx',
    contains: [
      "import { EmptyWorkspaceNewChat } from '@/passero/home/EmptyWorkspaceNewChat'",
      '<EmptyWorkspaceNewChat worktreeId={worktreeId} groupId={groupId} />'
    ],
    why: 'A workspace with no tabs shows the new chat page under its tab bar, preselected to that workspace, instead of a blank pane.',
    onConflict:
      "Keep upstream's version, then render EmptyWorkspaceNewChat in the tab group body when the group is visible, is not a split landing, the workspace's tabs are not all in other windows (allTabsElsewhere), it has no split groups and no tab is active."
  },
  {
    file: 'src/renderer/src/components/tab-bar/create-menu/TabBarNewTabMenuContent.tsx',
    contains: [
      "import { NewChatMenuItem } from '@/passero/home/NewChatMenuItem'",
      '<NewChatMenuItem worktreeId={worktreeId} />'
    ],
    why: "The tab bar's + menu starts with New chat (Cmd+N), which opens the new chat page for this workspace. Every other item stays.",
    onConflict:
      "Keep upstream's version, then render NewChatMenuItem first in TabBarNewTabMenuBody for the tab-bar surface when the menu is not terminal-only and is not a bot's or bot group's."
  },
  {
    file: 'src/renderer/src/components/onboarding/landing/Landing.tsx',
    contains: [
      'export function GitHubStarButton(',
      'export function LandingPreflight(',
      '<LandingPreflight />'
    ],
    why: 'The new chat page reuses the landing GitHub star button and the preflight banner. LandingPreflight keeps the active-host probe inside Landing.tsx, where the focus-read baseline already counts it.',
    onConflict:
      "Keep upstream's version, then export GitHubStarButton, and wrap the useLandingPreflightRuntime call and its PreflightBanner in an exported LandingPreflight component that Landing renders."
  },
  {
    file: 'src/renderer/src/components/agent/AgentLaunchPromptComposer.tsx',
    contains: ['placeholder?: string', 'placeholder ??'],
    why: "The new chat page's composer shows its own placeholder per mode (chat, a CLI, terminal).",
    onConflict:
      "Keep upstream's version, then add an optional placeholder prop that, when given, replaces the launch prompt's default placeholder."
  },
  {
    file: 'src/renderer/src/components/native-chat/composer/editor/NativeChatComposerField.tsx',
    contains: ['data-composer-actions=""'],
    why: "Marks the composer's attach and dictation row: the new chat page hides it and its + menu clicks that row's attach button.",
    onConflict:
      'Keep upstream\'s version, then put data-composer-actions="" back on the div that wraps NativeChatComposerActions.'
  },
  {
    file: 'src/shared/keybindings/definitions-core-4.ts',
    contains: ["id: 'chat.new'", "defaultBindings: platformBindings(['Mod+N'])"],
    why: 'Cmd+N (Ctrl+N on Windows and Linux) opens the new chat page. The renderer handles it in passero/home/new-chat-shortcut.ts, ahead of terminals and composers.',
    onConflict: "Keep upstream's version, then add the chat.new definition back with Mod+N."
  },
  {
    file: 'src/shared/keybindings/definitions-core-1.ts',
    contains: ["defaultBindings: platformBindings(['Mod+Shift+N'])"],
    why: 'Create worktree keeps only Mod+Shift+N, since Mod+N is New chat.',
    onConflict: "Keep upstream's version, then drop Mod+N from workspace.create's default bindings."
  },
  {
    file: 'src/shared/keybindings/types.ts',
    contains: ["| 'chat.new'"],
    why: 'The New chat keybinding id.',
    onConflict: "Keep upstream's version, then add 'chat.new' back to KeybindingActionId."
  },
  {
    file: 'src/renderer/src/components/settings/shortcuts/keybinding-title-copy.ts',
    contains: ["'chat.new': () => translate('keybindings.title.chatNew', 'New chat')"],
    why: 'Settings › Shortcuts shows the New chat title.',
    onConflict: "Keep upstream's version, then add the chat.new title entry back."
  },
  {
    file: 'src/renderer/src/hooks/app-commands/workspace-shortcut-ipc-bridge.ts',
    contains: [
      "import { registerNewChatShortcut } from '@/passero/home/new-chat-shortcut'",
      'registerNewChatShortcut(unsubs)'
    ],
    why: "Registers Passero's Cmd+N listener with the app's other shortcut owners.",
    onConflict:
      "Keep upstream's version, then call registerNewChatShortcut(unsubs) at the top of registerWorkspaceShortcutIpcBridge."
  }
]

for (const hook of HOOKS) {
  test(`${hook.file} keeps Passero's hook`, () => {
    const path = join(REPO, hook.file)
    const advice = `${hook.file}: ${hook.why} On conflict: ${hook.onConflict}`
    assert.ok(existsSync(path), `missing file. ${advice}`)
    const text = readFileSync(path, 'utf8')
    assert.deepEqual(
      hook.contains.filter((needle) => !text.includes(needle)),
      [],
      `missing text. ${advice}`
    )
    assert.deepEqual(
      (hook.absent ?? []).filter((needle) => text.includes(needle)),
      [],
      `text that should be gone is back. ${advice}`
    )
  })
}
