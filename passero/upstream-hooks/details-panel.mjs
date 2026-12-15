export const HOOKS = [
  {
    file: 'src/renderer/src/App.tsx',
    contains: [
      "import { installDetailsRouting } from './passero/details/details-state'",
      'const disposeDetailsRouting = installDetailsRouting()'
    ],
    why: "Routes to the Checks, Ports, Attached worktrees and PR Checks tabs (their shortcuts, a created PR, a restored tab) open Passero's Details with that section expanded; any other route, or closing the sidebar, leaves Details. installDetailsRouting subscribes once per window.",
    onConflict:
      "Keep upstream's version, then put the import back after the right-sidebar-closed-once import and call installDetailsRouting() once at module level, passing its dispose to import.meta.hot?.dispose, next to installRightSidebarClosedOnce."
  },
  {
    file: 'src/renderer/src/components/right-sidebar/RightSidebar.tsx',
    contains: [
      "} from '@/passero/details/details-state'",
      "} from '@/passero/details/right-sidebar-details-slot'",
      'const toggleRightSidebar = useRightSidebarToggleLeavingDetails()',
      'const detailsShown = useDetailsShown()',
      'const showsPanels = rightSidebarOpen && !creatingWorktree && !pendingBot && !detailsShown',
      'active={!detailsShown && effectiveTab === item.id}',
      'const toggleButton = rightSidebarOpen ? (',
      'const closeButton = <RightSidebarSlotButtons toggle={toggleButton} />',
      "<DetailsSlotHeader side={activityBarPosition === 'side'} buttons={closeButton} />",
      "{activityBarPosition === 'top' && hasDesktopWindowChrome && !detailsShown ? (",
      '<DetailsSlot shown={detailsShown}>{shownPluginPanel ? null : panelContent}</DetailsSlot>'
    ],
    why: "Details docks in the right sidebar's slot (src/renderer/src/passero/details/). While it shows, its panel takes the panel space (the sidebar's panels unmount, as when the sidebar closes), plugin panels hide, the top row holds only Details and the toggle with no tabs or More, and no side icon is active. The toggle then leaves Details for the tabs. The right-hand buttons are Details then the toggle wherever the sidebar puts its close button.",
    onConflict:
      "Keep upstream's version, then: read useDetailsShown() into detailsShown and swap toggleRightSidebar for useRightSidebarToggleLeavingDetails(); add !detailsShown to showsPanels, to the side icons' active and to the card-strip RightSidebarTopActivityBar condition; rename the toggle Tooltip element to toggleButton and set closeButton to <RightSidebarSlotButtons toggle={toggleButton} />; render DetailsSlotHeader instead of the top bar or side header while detailsShown; wrap the panel content expression in DetailsSlot."
  },
  {
    file: 'src/renderer/src/app-shell/chrome/TitlebarMainStrip.tsx',
    contains: [
      "import { RightSidebarSlotToggle } from '@/passero/details/right-sidebar-details-slot'",
      '<RightSidebarSlotToggle />'
    ],
    absent: ['<RightSidebarToggle />'],
    why: 'With the right sidebar closed, the Details button sits just left of its toggle on a workspace page.',
    onConflict:
      "Keep upstream's version, then render RightSidebarSlotToggle (Passero's Details button plus the upstream RightSidebarToggle) where upstream renders RightSidebarToggle, and import it instead."
  },
  {
    file: 'src/renderer/src/app-shell/AppWorkspaceShell.tsx',
    contains: [
      "import { RightSidebarSlotToggle } from '@/passero/details/right-sidebar-details-slot'",
      '<RightSidebarSlotToggle reservesTabStripWidth />'
    ],
    absent: ['<RightSidebarToggle />'],
    why: "The floating toggle for the closed sidebar gets the Details button just left of it, as the titlebar's does. reservesTabStripWidth sets --passero-details-button-width while the button shows, so the tab strip's right spacer leaves room for it.",
    onConflict:
      "Keep upstream's version, then render <RightSidebarSlotToggle reservesTabStripWidth /> where upstream renders the floating RightSidebarToggle, and import it instead."
  },
  {
    file: 'src/renderer/src/components/tab-group/panel/TabGroupHeaderStrip.tsx',
    contains: [
      "'calc(40px + var(--passero-details-button-width, 0px) + var(--window-controls-width, 0px))',"
    ],
    why: "The tab strip's right spacer sits under the floating right sidebar toggle. With the sidebar closed on a workspace page the Details button floats beside the toggle, so the spacer grows by the width right-sidebar-details-slot.tsx sets (26 px since ticket 09) and the pane menu at the strip's end stays clickable, 4 px from Details.",
    onConflict:
      "Keep upstream's version, then add var(--passero-details-button-width, 0px) to RIGHT_TITLEBAR_SPACER_STYLE's width calc."
  },
  {
    file: 'src/renderer/src/i18n/locales/en.json',
    contains: ['"details": {', '"environment": "Environment"', '"subagents": "Subagents"'],
    why: "Strings for the Passero Details panel (passero.details.*). Sections that embed upstream panels reuse those tabs' own titles.",
    onConflict: "Keep upstream's version, then add passero.details back inside the passero block."
  },
  {
    file: 'src/renderer/src/i18n/locales/zh.json',
    contains: ['"details": {', '"environment": "环境"', '"subagents": "子智能体"'],
    why: 'Chinese strings for the Passero Details panel (passero.details.*).',
    onConflict: "Keep upstream's version, then add passero.details back inside the passero block."
  },
  {
    file: 'src/renderer/src/i18n/locales/zh-Hant.json',
    contains: ['"details": {', '"environment": "環境"', '"subagents": "子智慧體"'],
    why: 'Traditional Chinese strings for the Passero Details panel (passero.details.*).',
    onConflict: "Keep upstream's version, then add passero.details back inside the passero block."
  }
]
