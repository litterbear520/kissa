export const HOOKS = [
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
    why: 'New session comes right after the Router row, then Search as a plain row like Tasks and Automations (no filled pill). Row text strength comes from src/renderer/src/passero/sidebar/passero-sidebar.css.',
    onConflict:
      "Keep upstream's version, then render <NewSessionNavRow /> first inside the sidebar-navigation div and drop the background class from the Search button."
  },
  {
    file: 'src/renderer/src/components/sidebar/worktree-list/rows/SectionHeader.tsx',
    contains: [
      "import { ProjectRowActions } from '@/passero/sidebar/ProjectRowActions'",
      '<ProjectRowActions'
    ],
    why: 'A project row shows ⋯ and New chat on hover. ⋯ holds New chat, New workspace…, Reveal in Finder and every project action; in the main window it replaces the + (New workspace) button, and other windows keep the +.',
    onConflict:
      "Keep upstream's version, then render <ProjectRowActions /> where upstream renders RepoHeaderProjectActionsMenu and RepoHeaderCreateWorkspaceButton for repo rows. It reads the row's props from ProjectRowMenuScope; if upstream adds props to either, add them to ProjectRowMenuProps."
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
  }
]
