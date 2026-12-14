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
    why: "Tells the new chat page that the workspace it asked for exists, with its id and whether the user is still looking at it, so the page's first message or command starts there. Cancelled and failed creations never reach this line.",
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
      "Keep upstream's version, then render EmptyWorkspaceNewChat in the tab group body when the group is visible, is not a split landing, the workspace has no split groups and no tab is active."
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
  })
}
