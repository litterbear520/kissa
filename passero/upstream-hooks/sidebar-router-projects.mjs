export const HOOKS = [
  {
    file: 'src/renderer/src/components/sidebar/chrome/SidebarNav.tsx',
    contains: [
      "import { RouterNavRow } from '@/passero/sidebar/RouterNavRow'",
      "import { NavMoreRow } from '@/passero/sidebar/NavMoreRow'",
      '{projectScoped ? null : <RouterNavRow />}',
      '<NavMoreRow />'
    ],
    absent: ['<AgentDashboardSidebarEntry />'],
    why: 'The nav starts with the Router row and ends with More. More lists every page entry that is not its own row (its upstream "show … button" setting is off), plus the Agent Dashboard, which therefore no longer gets a row here. The Onboarding checklist keeps its own row while setup is unfinished.',
    onConflict:
      "Keep upstream's version, then render <RouterNavRow /> before <NewSessionNavRow /> outside project windows, render <NavMoreRow /> last in the non-project-scoped fragment, and drop the AgentDashboardSidebarEntry row with its import. A new upstream page row with a show setting gets a line in src/renderer/src/passero/sidebar/nav-entries.ts."
  },
  {
    file: 'src/renderer/src/components/sidebar/index.tsx',
    contains: [
      "import { ProjectsSection } from '@/passero/sidebar/ProjectsSection'",
      '<ProjectsSection />',
      'reorderable={botsShown}',
      "useAppStoreKey('collapsedGroups', (collapsedGroups) =>\n    collapsedGroups.has(PROJECTS_SECTION_GROUP_KEY)"
    ],
    why: 'The Projects section sits right under the nav. The repository list (仓库) always folds, because Router, Projects and Recent stay above and below it even without Bots.',
    onConflict:
      "Keep upstream's version, then render <ProjectsSection /> right after <SidebarNav projectScoped={false} /> in the main window, read projectsCollapsed without the botsShown guard, and pass collapsible with reorderable={botsShown} to the repository SidebarHeader."
  },
  {
    file: 'src/renderer/src/components/sidebar/chrome/SidebarHeader.tsx',
    contains: ["t('dashboard.sidebar.projects', 'Repositories')"],
    why: 'The repository list is titled 仓库 (Repositories in English), so Projects means only Router Projects. The inline default must match en.json.',
    onConflict:
      "Keep upstream's version, then set the inline default of dashboard.sidebar.projects to 'Repositories'."
  },
  ...Object.entries({
    en: 'Repositories',
    zh: '仓库',
    'zh-Hant': '倉庫',
    de: 'Repositorys',
    es: 'Repositorios',
    fr: 'Dépôts',
    ja: 'リポジトリ',
    ko: '저장소',
    pt: 'Repositórios',
    ru: 'Репозитории',
    tr: 'Depolar'
  }).map(([locale, title]) => ({
    file: `src/renderer/src/i18n/locales/${locale}.json`,
    contains: [`"projects": "${title}"`],
    why: 'dashboard.sidebar.projects titles the repository list, which is now 仓库, so Projects means only Router Projects.',
    onConflict:
      "Keep upstream's version, then set dashboard.sidebar.projects back to this locale's word for Repositories."
  })),
  {
    file: 'src/renderer/src/components/sidebar/worktree-list/rows/SectionHeader.tsx',
    contains: [": 'font-medium'"],
    why: 'Repository rows use medium weight, as in the prototype.',
    onConflict: "Keep upstream's version, then give non-pinned header titles font-medium."
  },
  {
    file: 'src/shared/workspace-cards/workspace-card-facts.ts',
    contains: ["'v2' | 'line'"],
    why: "Card templates can read options.style == 'line', Passero's one-line workspace row.",
    onConflict: "Keep upstream's version, then add 'line' to WorkspaceCardStyle."
  },
  {
    file: 'src/shared/worktree/card-display-settings-types.ts',
    contains: ['passeroWorktreeCardLine?: boolean'],
    why: 'One line is the default Card style; this setting turns false once another style is picked.',
    onConflict: "Keep upstream's version, then add passeroWorktreeCardLine?: boolean back."
  },
  {
    file: 'src/renderer/src/store/appearance/worktree-card-style.ts',
    contains: [
      "export type WorktreeCardStyle = 'line' | 'classic' | 'v1' | 'v2'",
      "if (settings?.passeroWorktreeCardLine !== false) {\n    return 'line'",
      'export function isNewWorktreeCardStyle(',
      'return isNewWorktreeCardStyle(selectDrawnWorktreeCardStyle(state))',
      'return { passeroWorktreeCardLine: true }',
      '): boolean {\n  return settings != null\n}'
    ],
    why: "Adds the One line style ('line'), first in every style picker and the default. It is classic underneath, so it never counts as a new (v1/v2) card. Every profile keeps the Card style switcher, because upstream hides it for new profiles once they sit on Minimal, which would strand anyone who picks Minimal over the default One line.",
    onConflict:
      "Keep upstream's version, then add 'line' first to WorktreeCardStyle and WORKTREE_CARD_STYLES, return 'line' from selectSavedWorktreeCardStyle unless passeroWorktreeCardLine is false, make selectDrawsNewWorktreeCards use isNewWorktreeCardStyle (v1 or v2 only), have worktreeCardStyleSettingsPatch set passeroWorktreeCardLine (true for line, false for the others), and make isWorktreeCardStyleInSettings return settings != null."
  },
  {
    file: 'src/shared/rpc-contract/client-ui/client-settings-params.ts',
    contains: ['passeroWorktreeCardLine: z.boolean().optional(),'],
    why: 'Paired clients write the One line choice to the host like the other card-style settings.',
    onConflict:
      "Keep upstream's version, then accept passeroWorktreeCardLine: z.boolean().optional() in the settings.update params next to experimentalWorktreeCardV2."
  },
  {
    file: 'src/main/runtime/client/settings/runtime-client-settings-shape.ts',
    contains: ["  | 'experimentalWorktreeCardV2'\n  | 'passeroWorktreeCardLine'"],
    why: 'settings.get returns and settings.update accepts the One line choice, so paired clients draw the host style.',
    onConflict:
      "Keep upstream's version, then add 'passeroWorktreeCardLine' after 'experimentalWorktreeCardV2' in both RuntimeClientSettings and RuntimeClientSettingsUpdate."
  },
  {
    file: 'src/main/runtime/client/settings/runtime-client-settings.ts',
    contains: ['passeroWorktreeCardLine: settings.passeroWorktreeCardLine !== false,'],
    why: 'The host reports One line (absent means on, the default) so a paired client can tell a Passero host from an older one.',
    onConflict:
      "Keep upstream's version, then add passeroWorktreeCardLine: settings.passeroWorktreeCardLine !== false next to experimentalWorktreeCardV2 in get()."
  },
  {
    file: 'src/main/runtime/construction/runtime-store-contract.ts',
    contains: ["passeroWorktreeCardLine?: GlobalSettings['passeroWorktreeCardLine']"],
    why: 'The runtime store reads the One line setting for settings.get.',
    onConflict:
      "Keep upstream's version, then add the passeroWorktreeCardLine line after experimentalWorktreeCardV2."
  },
  {
    file: 'src/main/runtime/client/settings/runtime-workspace-view-change-events.ts',
    contains: ["  'passeroWorktreeCardLine',"],
    why: 'A One line change on the host tells paired clients to re-read their workspace view.',
    onConflict:
      "Keep upstream's version, then add 'passeroWorktreeCardLine' to WORKSPACE_VIEW_SETTINGS."
  },
  {
    file: 'src/renderer/src/web/runtime/client/web-runtime-session.ts',
    contains: [
      'worktreeCardLineRuntimeEnvironmentId: string | null',
      'worktreeCardLineRuntimeEnvironmentId: null,'
    ],
    why: 'A paired client remembers which host reported One line, and only writes the setting to that host.',
    onConflict:
      "Keep upstream's version, then add worktreeCardLineRuntimeEnvironmentId (string | null, starting null) next to worktreeCardV2RuntimeEnvironmentId."
  },
  {
    file: 'src/renderer/src/web/preload-api/workspaces/web-worktree-card-style-sync.ts',
    contains: [
      'webRuntimeState.worktreeCardLineRuntimeEnvironmentId =',
      'passeroWorktreeCardLine: host.passeroWorktreeCardLine === true,',
      'webRuntimeState.worktreeCardLineRuntimeEnvironmentId === environmentId',
      'export function hostGated('
    ],
    why: 'A paired client mirrors the host One line choice; a host without the field draws its upstream style, so it reads as not line. Updates carry the field only to a host that reported it, because older hosts reject unknown keys.',
    onConflict:
      "Keep upstream's version, then in read() record worktreeCardLineRuntimeEnvironmentId and mirror passeroWorktreeCardLine (true only when the host says true), in updates() send passeroWorktreeCardLine only to that environment, and keep hostGated() listing every host-gated card field. web-worktree-card-style-sync.test.ts checks both."
  },
  {
    file: 'src/renderer/src/web/preload-api/preferences/web-settings-api.ts',
    contains: ['runtimeEnvironment.id !== webRuntimeState.worktreeCardLineRuntimeEnvironmentId'],
    why: "A host without One line can't keep the choice, so the client does not save it locally either.",
    onConflict:
      "Keep upstream's version, then drop passeroWorktreeCardLine from set() updates when the active host did not report it, like experimentalWorktreeCardV2."
  },
  {
    file: 'src/renderer/src/web/preload-api/preferences/web-preferences-store.ts',
    contains: [
      'cardPreferences.hostGated(runtimeUpdates)',
      'delete runtimeSettings.passeroWorktreeCardLine'
    ],
    why: 'The One line write goes only to the host that reported it, and a reply from a host that is no longer active does not overwrite it.',
    onConflict:
      "Keep upstream's version, then route card updates through chatSettings.call when cardPreferences.hostGated(runtimeUpdates) says so (it replaces the worktreeCardDetailsRow and experimentalWorktreeCardV2 checks and adds passeroWorktreeCardLine), and delete passeroWorktreeCardLine from a stale host's reply."
  },
  {
    file: 'src/renderer/src/components/sidebar/worktree-list/navigation/sidebar-shortcut-step.ts',
    contains: [
      "!isSecondaryAppWindow() &&\n      (state.sidebarBody ?? 'workspaces') !== 'agents' &&\n      state.collapsedGroups.has(PROJECTS_SECTION_GROUP_KEY)"
    ],
    absent: ["import { selectSidebarBotsShown } from './sidebar-keyboard-cycle-state'"],
    why: 'The 仓库 list folds without Bots too (see index.tsx), so the Previous/Next workspace shortcut skips its rows whenever it is folded in the main list, not only when Bots shows.',
    onConflict:
      "Keep upstream's version, then compute projectsShown from the fold, the main window and a non-agents sidebar body, without selectSidebarBotsShown's bots check."
  },
  {
    file: 'src/renderer/src/components/dashboard/sidebar/AgentDashboardSidebarEntry.tsx',
    contains: ['export function DashboardBucketCounts({'],
    why: "The Agent Dashboard sits in the More menu, and the More row and that menu item show its live counts with upstream's component.",
    onConflict: "Keep upstream's version, then export DashboardBucketCounts."
  },
  {
    file: 'src/renderer/src/components/sidebar/workspace-card/controller/use-worktree-card-foundation.ts',
    contains: [
      'const newCardStyle = isNewWorktreeCardStyle(drawnCardStyle) && !compactLine',
      "const lineCard = drawnCardStyle === 'line' && !compactLine",
      '    lineCard,'
    ],
    why: 'A line card is classic underneath and ignores the Compact card setting; card.lineCard tells the template and the surface it is one.',
    onConflict:
      "Keep upstream's version, then derive newCardStyle with isNewWorktreeCardStyle, add lineCard, keep compactWorktreeCards off for line cards, and return lineCard."
  },
  {
    file: 'src/renderer/src/components/sidebar/workspace-card/template/build-workspace-card-facts.ts',
    contains: ["style: card.lineCard\n        ? 'line'"],
    why: "Line cards report options.style 'line' to the template.",
    onConflict: "Keep upstream's version, then map card.lineCard to 'line' first in options.style."
  },
  {
    file: 'src/renderer/src/components/sidebar/workspace-card/template/default-workspace-card.json',
    contains: [
      '"line": "options.style == \'line\'"',
      '"LineIdentity": {',
      '{ "el": "PasseroWorkspaceGlyph" }',
      '"hoverDetails": "!vars.hasWindowMarker && (vars.line ||',
      '"when": "host.kind != \'ssh\' && vars.hostLabel != null",',
      '"when": "!vars.v2 && !vars.line && (options.show.status || vars.hasWindowMarker)"'
    ],
    why: 'The line layout: branch or home mark, name, host tag (vars.hostLabel, so the Host display option applies; or the SSH control) at the end, New chat on hover, sessions straight under it. Everything else the card used to show is in the details hover card, which every line row has.',
    onConflict:
      "Keep upstream's version, then add vars.line, the LineIdentity def, the vars.line branch inside DetailsHover, vars.line in hoverDetails, hoverBranch and singleLine, no StatusLane for line, and gap none on the root stack for line. New upstream title-row elements go in LineIdentity only if they are small marks; anything else stays in the hover card."
  },
  {
    file: 'src/renderer/src/components/sidebar/workspace-card/surface/worktree-card-surface.tsx',
    contains: [
      "card.lineCard && 'py-0'",
      "data-worktree-card-line={card.lineCard ? '' : undefined}"
    ],
    why: 'Line rows set their own 28px height; passero-sidebar.css styles them through data-worktree-card-line.',
    onConflict:
      "Keep upstream's version, then add card.lineCard && 'py-0' after the padding classes and the data-worktree-card-line attribute on the surface."
  },
  {
    file: 'src/renderer/src/components/sidebar/workspace-card/activity/WorktreeCardAgents.tsx',
    contains: [
      "import { useLineRows } from '@/passero/sidebar/line-rows'",
      'const summary = !lineRows && !newCardStyle'
    ],
    why: 'Under a line row the sessions are listed directly, never behind an "N agents" summary.',
    onConflict:
      "Keep upstream's version, then read useLineRows() in the body and skip the summary when it is true."
  },
  {
    file: 'src/renderer/src/components/sidebar/worktree-list/viewport/VirtualizedWorktreeViewport.tsx',
    contains: [
      'const newCardStyle = isNewWorktreeCardStyle(cardStyle)',
      "const projection = useLineRowGaps(lineage.projection, cardStyle === 'line')",
      "import { RecentInList } from '@/passero/sessions/recent-placement'",
      '        <RecentInList />'
    ],
    why: "Line rows stack with no gap between workspaces, and only v1/v2 count as new cards. Passero's Recent list closes the repo list's scroll, after the last repository, as the design has it.",
    onConflict:
      "Keep upstream's version, then derive newCardStyle with isNewWorktreeCardStyle and pass the lineage projection through useLineRowGaps. Render <RecentInList /> inside the scroll root, right after the data-worktree-sidebar-content div, and import it."
  },
  {
    file: 'src/renderer/src/components/sidebar/worktree-list/viewport/use-virtualizer.ts',
    contains: [
      'const headerGapTrim = useLineRowHeaderTrim()',
      '- headerGapTrim',
      '? -headerGapTrim',
      'scrollPaddingStart: getWorktreeSidebarRevealTopInset(hasHostHeaders) - headerGapTrim'
    ],
    why: "With line rows, the first workspace sits straight under its repository header, without the 6px gap. A reveal leaves no gap under the pinned header either: with the 6px it stopped short of handing the pinned slot to the revealed row's own header, so the previous header covered it.",
    onConflict:
      "Keep upstream's version, then subtract useLineRowHeaderTrim() from header rows' measured and estimated sizes and from scrollPaddingStart."
  },
  {
    file: 'src/renderer/src/components/sidebar/worktree-list/navigation/worktree-sidebar-reveal.ts',
    contains: [
      "import { lineRowHeaderTrimIn } from '@/passero/sidebar/line-rows'",
      ') - lineRowHeaderTrimIn(container)',
      'WORKTREE_REVEAL_TOP_CLEARANCE -\n            lineRowHeaderTrimIn(container)'
    ],
    why: "Upstream's reveal clearance is its 6px gap under a repository header, which line rows trim. Keeping it put the first workspace of a repository 34px below the top while its header sits 32px above it, so the reveal stopped short of the sticky hand-off and the previous repository header stayed pinned over this one.",
    onConflict:
      "Keep upstream's version, then subtract lineRowHeaderTrimIn(container) from every reveal inset built from WORKTREE_REVEAL_TOP_CLEARANCE (the pinned-header inset and the sticky-header bottom plus clearance)."
  },
  {
    file: 'src/renderer/src/components/sidebar/worktree-list/viewport/virtual-rows.ts',
    contains: ["(args.rows[nextStickyAfterGroup]?.type === 'host-header' || hostIndex === null)"],
    why: 'With no host pinned, the next repository header pushes the pinned one out of its slot instead of sliding under it, so two repository headers are never drawn on top of each other. The range render that pins the next header lands at the offset where the push ends.',
    onConflict:
      "Keep upstream's version, then also compute groupPush for a next group header when hostIndex is null, and keep the no-host group case in virtual-rows.test.ts expecting a push."
  },
  {
    file: 'src/renderer/src/components/sidebar/worktree-list/viewport/virtual-rows.test.ts',
    contains: ["it('pushes a pinned group out as the next group arrives when no host is pinned'"],
    why: 'Upstream asserted that a group never pushes; with no host pinned it now does.',
    onConflict:
      "Keep upstream's version, then move the no-host group case into its own test expecting groupPush { start: 272, end: 300 }."
  },
  {
    file: 'src/renderer/src/components/sidebar/workspace-card/template/use-worktree-card-style-labels.ts',
    contains: ["line: t('passero.sidebar.cardStyleLine', 'One line')"],
    why: 'The style pickers name the line style.',
    onConflict: "Keep upstream's version, then add the line label."
  },
  {
    file: 'src/renderer/src/components/sidebar/workspace-card/template/worktree-card-style-telemetry.ts',
    contains: ["if (style === 'line') {"],
    why: "Upstream's telemetry schema has no 'line' style, so switching to it is not sent.",
    onConflict:
      "Keep upstream's version, then return early for 'line' in trackWorktreeCardStyleChanged."
  },
  {
    file: 'src/renderer/src/components/sidebar/workspace-card/template/use-worktree-cards-intro-notice.ts',
    contains: ["savedStyle === 'line'\n    ) {", "savedStyle === null || savedStyle === 'line' ||"],
    why: 'Line rows get no card-style upgrade note; without this the v1 branch would preview Minimal over them.',
    onConflict:
      "Keep upstream's version, then return early from the notice effect and from the hook when savedStyle is 'line'."
  }
]
