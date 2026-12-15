export const HOOKS = [
  {
    file: 'src/renderer/src/components/tab-group/panel/TabGroupPaneActionsMenu.tsx',
    contains: [
      'className="my-auto flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground'
    ],
    why: "The tab strip's pane actions ⋯ is 28 px, the same size as the Details and right sidebar buttons beside it, so the top-right corner reads as one row of icons (ticket 09).",
    onConflict:
      "Keep upstream's version, then set the pane actions trigger button to size-7 instead of its size-6."
  },
  {
    file: 'src/renderer/src/components/tab-bar/quick-commands/TabBarQuickCommandsMenu.tsx',
    contains: [
      "{/* Passero: icon only; the hidden label keeps the Run string's call site so no locale catalog changes. */}",
      '<span className="hidden">'
    ],
    absent: ['@max-[480px]/tab-strip:hidden'],
    why: "The quick command split button shows only its icons; the command's name stays in the run button's tooltip and aria label. It stays its own button rather than going into ⋯, because ⋯'s quick-command submenu has no one-click run of the last command, search, edit or delete.",
    onConflict:
      "Keep upstream's version, then set the class of the span that shows the most recent command's label (or 'Run') after the Play icon to hidden, with the Passero comment above it. The span stays so the Run string keeps its call site and no locale catalog changes."
  },
  {
    file: 'src/renderer/src/components/status-bar/StatusBarUsageArea.tsx',
    contains: [
      "import { usageChipShowsPercentage } from './usage/usage-unit-label'",
      '<BarChart3 className="size-3.5 text-muted-foreground" />'
    ],
    absent: ['<UsageUnitLabel', 'data-measure-unit'],
    why: "The status bar keeps icons and values only. The leading Used/Remaining word is gone (each chip's hover already says '% used' or '% left'), and a machine with no usage shows a chart icon instead of the word Usage.",
    onConflict:
      "Keep upstream's version, then remove the visible UsageUnitLabel, its measuring span and showUnitLabel, and render the BarChart3 icon where the trigger shows the Usage word for an empty roster."
  },
  {
    file: 'src/renderer/src/components/status-bar/composition/status-bar-usage-collapse.ts',
    contains: ['if (widths.unitLabelWidth > 0 && chips.some((chip) => chip.percentage[level])) {'],
    why: 'With no unit label in the row its measured width is 0, so the row width must not count a gap for it, or usage chips collapse 12 px early.',
    onConflict:
      "Keep upstream's version, then guard rowWidth's unit-label push with widths.unitLabelWidth > 0."
  },
  {
    file: 'src/renderer/src/components/status-bar/usage/StatusBarUsageEmptyCta.tsx',
    contains: ['{remoteOwner ? <span>--</span> : null}'],
    why: "The empty-usage button shows only its chart icon; its name stays in the aria label and the hover card's title explains it.",
    onConflict:
      "Keep upstream's version, then render the label span only for a remote owner ('--'), never the local 'Configure usage tracking' text."
  },
  {
    file: 'src/renderer/src/components/status-bar/StatusBarSurface.tsx',
    contains: [
      'className="relative inline-flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground"',
      'bg-status-warning-text ring-1 ring-shell-frame'
    ],
    why: "The status bar's floating terminal button is a plain icon like the other status items, with no border, fill or shadow; its attention dot uses the status bar attention pill's warning token, and its ring matches the bar behind it.",
    onConflict:
      "Keep upstream's version, then give the floating terminal toggle button the plain icon classes above and its attention dot bg-status-warning-text ring-1 ring-shell-frame."
  },
  {
    file: 'src/shared/settings/default-global-settings.ts',
    contains: ['    showTitlebarAppName: false,'],
    why: "The titlebar's app name is off by default, as in the prototype. Settings > Appearance > Show Titlebar App Name still turns it on.",
    onConflict: "Keep upstream's version, then set showTitlebarAppName to false."
  }
]
