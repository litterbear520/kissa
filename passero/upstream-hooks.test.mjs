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
    file: 'src/renderer/src/components/agent/AgentLaunchPickerDropdown.tsx',
    contains: [
      "import { PasseroAgentTabs } from '@/passero/model-picker/PasseroAgentTabs'",
      'const Rail = isSwitcher ? PasseroAgentTabs : AgentPickerAgentRail',
      '<Rail'
    ],
    why: 'The in-chat model picker (switcher variant) shows its agents as a row of tabs over the search and models, as in the Passero prototype; the launch variant keeps the upstream rail.',
    onConflict:
      "Keep upstream's version, then render PasseroAgentTabs instead of AgentPickerAgentRail when variant is 'switcher'. If upstream adds props to AgentPickerAgentRail, give PasseroAgentTabs (src/renderer/src/passero/model-picker/PasseroAgentTabs.tsx) the same props and behavior."
  },
  {
    file: 'src/renderer/src/components/agent/AgentLaunchSetupFooter.tsx',
    contains: [
      "import { PasseroEffortArea } from '@/passero/model-picker/PasseroEffortArea'",
      '<PasseroEffortArea'
    ],
    why: "The switcher's effort footer is Passero's effort section: the level name over a quiet track, with Ultracode or Persistent as a switch, and the level that lights the popover's energy border.",
    onConflict:
      "Keep upstream's version, then return <PasseroEffortArea entry options onSet /> from the density === 'switcher' branch of AgentLaunchSetupSelectFooter, with onSet turning each pick into optionEdit(entry, option, value, currentModel) for onEdit. If upstream adds controls to that footer, add them to PasseroEffortArea."
  },
  {
    file: 'src/renderer/src/components/native-chat/session/options/controls/NativeChatSessionOptionPickers.tsx',
    contains: [
      "import { PasseroEnergyBorder, sayPasseroOption } from '@/passero/model-picker/composer-picker-hooks'",
      'nativeChatOptionValuesLabel(options, sayPasseroOption)',
      "nativeChatSessionChoiceLabel(effortChoice, sayPasseroOption, 'effort')",
      'harnessSwitchOptionsLabel(pendingSwitch, liveOptionsLabel, sayPasseroOption)',
      'effortLevel={pendingSwitch ? pendingSwitch.effort : effortChoice?.value}',
      'data-passero-model-picker=""',
      'w-[min(20rem,var(--radix-popover-content-available-width))]',
      '<PasseroEnergyBorder />'
    ],
    why: "The composer's model popover is 20rem wide with Passero's energy border, the pill names effort levels in English in every language, and the pill colors the level it names.",
    onConflict:
      "Keep upstream's version, then put back: the sayPasseroOption say for the pill's options label (live and pending switch) and for its tooltip's effort name and trigger copy, the effortLevel prop on the trigger, data-passero-model-picker and the 20rem switcher width on PopoverContent, and <PasseroEnergyBorder /> as PopoverContent's last child."
  },
  {
    file: 'src/renderer/src/components/native-chat/session/options/controls/NativeChatSessionOptionPickerTrigger.tsx',
    contains: ['effortLevel?: string', 'data-passero-effort={props.effortLevel}'],
    why: "The composer pill's effort label carries its level, so Passero's model-picker.css colors it and rings the pill from Extra high up.",
    onConflict:
      "Keep upstream's version, then take the effortLevel prop again and set data-passero-effort={props.effortLevel} on the span that shows optionsLabel."
  },
  {
    file: 'src/renderer/src/components/native-chat/session/options/controls/NativeChatEffortSlider.tsx',
    contains: [
      '<span aria-hidden className="relative grid shrink-0 text-xs font-medium">',
      'w-[1000%] rounded-full bg-primary',
      'data-effort-thumb=""'
    ],
    why: "Passero's effort section reuses this slider unchanged and styles it from outside: PasseroEffortArea hides the label column (the slider's first child span) and src/renderer/src/passero/model-picker/model-picker.css colors the fill through [role='slider'] > span:first-child > span > span, sizes gradients to a tenth of the 1000% fill strip, and recolors the thumb.",
    onConflict:
      "Keep upstream's version. If the label column, the fill strip's width or nesting, or the thumb marker changed, update the [&>span:first-child]:hidden class in PasseroEffortArea.tsx and the slider selectors in model-picker.css to match, then check the picker fixtures (pnpm fixtures:shot passero/model-picker/PasseroModelPicker --theme both)."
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
