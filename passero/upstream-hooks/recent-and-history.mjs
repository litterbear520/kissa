export const HOOKS = [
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
      "import { SidebarContentViewport } from '@/passero/sessions/SidebarContentViewport'"
    ],
    why: "The sidebar ends with Passero's Recent list: the newest sessions, then View all for the All sessions page. Passero's SidebarContentViewport renders upstream's viewport with Recent after its children in the main window, outside the agents inbox; the file has no room for more lines (max-lines 400).",
    onConflict:
      "Keep upstream's version, then import SidebarContentViewport from '@/passero/sessions/SidebarContentViewport' instead of './SidebarContentViewport'. If upstream renames the component or changes its props, follow it in the Passero wrapper."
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
      '"openInSidebar": "Open All sessions"'
    ],
    absent: ['"aiVaultSessionHistory"'],
    why: 'Strings for the Passero sidebar and All sessions page (passero.sidebar.*, passero.sessions.*); the Settings label sessionHistory.settings.openInSidebar names the page it now opens.',
    onConflict:
      "Keep upstream's version, add the passero block back at the end, and set sessionHistory.settings.openInSidebar back to the All sessions wording."
  },
  {
    file: 'src/renderer/src/i18n/locales/zh-Hant.json',
    contains: [
      '"newSession": "新會話"',
      '"newChat": "新對話"',
      '"title": "全部會話"',
      '"openInSidebar": "打開全部會話"'
    ],
    absent: ['"aiVaultSessionHistory"'],
    why: 'Traditional Chinese strings for the Passero sidebar and All sessions page (passero.sidebar.*, passero.sessions.*); the Settings label sessionHistory.settings.openInSidebar names the page it now opens.',
    onConflict:
      "Keep upstream's version, add the passero block back at the end, and set sessionHistory.settings.openInSidebar back to the All sessions wording."
  },
  {
    file: 'src/renderer/src/i18n/locales/zh.json',
    contains: [
      '"newSession": "新会话"',
      '"newChat": "新对话"',
      '"title": "全部会话"',
      '"openInSidebar": "打开全部会话"'
    ],
    absent: ['"aiVaultSessionHistory"'],
    why: 'Chinese strings for the Passero sidebar and All sessions page (passero.sidebar.*, passero.sessions.*); the Settings label sessionHistory.settings.openInSidebar names the page it now opens.',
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
  }))
]
