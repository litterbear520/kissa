export const HOOKS = [
  {
    file: 'src/renderer/src/components/tab-group/panel/TabGroupPaneActionsMenu.tsx',
    contains: [
      'className="my-auto flex h-pill w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground'
    ],
    why: "The tab strip's pane actions ⋯ is 28 px wide like the Details and right sidebar buttons beside it, so the top-right corner reads as one row of icons (ticket 09). It stays h-pill tall because the strip row around it is h-pill with overflow hidden; a 28 px height would be clipped.",
    onConflict:
      "Keep upstream's version, then set the pane actions trigger button to h-pill w-7 instead of its size-6."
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
      '<BarChart3 className="size-3.5 text-muted-foreground" />',
      "? t('auto.components.status.bar.usageUnitLabel.used', 'Used')"
    ],
    absent: ['<UsageUnitLabel', 'data-measure-unit'],
    why: "The status bar keeps icons and values only. The leading Used/Remaining word is gone (each chip's hover already says '% used' or '% left'), and a machine with no usage shows a chart icon instead of the word Usage. The Used/Remaining word moves into the usage button's title, so the Detailed form (whose chips have no title) still says which one the percentages are.",
    onConflict:
      "Keep upstream's version, then remove the visible UsageUnitLabel, its measuring span and showUnitLabel, and render the BarChart3 icon where the trigger shows the Usage word for an empty roster, and make the trigger's title the Used/Remaining word joined with remoteOwner?.label."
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
  },
  {
    file: 'src/renderer/src/app-shell/chrome/use-app-chrome-layout.ts',
    contains: ['const showTitlebarAppName = showTitlebarAppNameSetting === true'],
    why: 'The titlebar app name is default-off in Passero, so a missing value (settings not loaded yet) must hide it, or it flashes on the first frame.',
    onConflict:
      "Keep upstream's version, then read showTitlebarAppName as === true instead of !== false."
  },
  {
    file: 'src/main/startup/main-window/main-process-i18n-menu.ts',
    contains: [
      "key === 'showMobileButton' || key === 'showTitlebarAppName'",
      'showTitlebarAppName: settings.showTitlebarAppName === true,'
    ],
    why: "The app menu's Show Titlebar App Name item treats a missing value as off, like the default-off Mobile item, so its check mark and toggle agree with Passero's default.",
    onConflict:
      "Keep upstream's version, then toggle showTitlebarAppName with the showMobileButton branch (current[key] !== true) and report it in getAppearanceState as === true."
  }
]
