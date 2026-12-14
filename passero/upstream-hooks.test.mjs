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
    file: 'src/renderer/src/i18n/locales/en.json',
    contains: ['"passero": {', '"newSession": "New session"'],
    why: 'Strings for the Passero sidebar (passero.sidebar.*).',
    onConflict: "Keep upstream's version and add the passero block back at the end."
  },
  {
    file: 'src/renderer/src/i18n/locales/zh-Hant.json',
    contains: ['"newSession": "新會話"', '"newChat": "新對話"'],
    why: 'Traditional Chinese strings for the Passero sidebar (passero.sidebar.*).',
    onConflict: "Keep upstream's version and add the passero block back at the end."
  },
  {
    file: 'src/renderer/src/i18n/locales/zh.json',
    contains: ['"newSession": "新会话"', '"newChat": "新对话"'],
    why: 'Chinese strings for the Passero sidebar (passero.sidebar.*).',
    onConflict: "Keep upstream's version and add the passero block back at the end."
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
