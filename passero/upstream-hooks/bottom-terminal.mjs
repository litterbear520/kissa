export const HOOKS = [
  {
    file: 'src/renderer/src/components/tab-group/TabGroupSplitLayout.tsx',
    contains: [
      "import { BottomDockedSplitTree } from '@/passero/bottom-panel/BottomDockedSplitTree'",
      '<BottomDockedSplitTree'
    ],
    why: "The workspace's tab groups render through Passero's BottomDockedSplitTree, which docks the bottom terminal panel (Ctrl+`) under the main area when the panel's split is the layout root, and renders the plain tree otherwise (ticket 10).",
    onConflict:
      "Keep upstream's version, then render BottomDockedSplitTree (same props) where upstream renders TabGroupSplitNodeTree, and import it instead."
  },
  {
    file: 'src/renderer/src/components/tab-group/TabGroupSplitNodeTree.tsx',
    contains: [
      "nodePath = '',",
      "const splitGroups = hasSplitGroups ?? layout.type === 'split'",
      'nodePath={nodePath}'
    ],
    why: "BottomDockedSplitTree draws the main area and the bottom panel as two branches of the workspace's root split. nodePath keeps their resize seams writing the right split, and hasSplitGroups keeps both strips styled as one split.",
    onConflict:
      "Keep upstream's version, then add optional nodePath (default '') and hasSplitGroups props, pass nodePath to the root SplitNode instead of \"\", and hasSplitGroups ?? layout.type === 'split' as its hasSplitGroups."
  },
  {
    file: 'src/renderer/src/components/terminal-pane/mounting/TerminalPaneOverlayLayer.tsx',
    contains: [
      "import { useHiddenPanelGroupIds } from '@/passero/bottom-panel/use-hidden-panel-groups'",
      '!hiddenPanelGroupIds.has(tab.groupId)'
    ],
    why: 'A closed bottom panel (or the main area under a maximized one) keeps its groups in the layout but draws no strip or body. Its terminals count as background tabs, so their programs keep running and they are not fitted to a missing rectangle.',
    onConflict:
      "Keep upstream's version, then read useHiddenPanelGroupIds(worktreeId) and make each terminal assignment's isActiveInGroup false when its group is in that set."
  },
  {
    file: 'src/renderer/src/components/tab-group/panel/TabGroupHeaderStrip.tsx',
    contains: [
      "import { TabStripSlotButtons } from '@/passero/details/right-sidebar-details-slot'",
      '<TabStripSlotButtons shown={reserveClosedExplorerToggleSpace && rightSidebarOpen} />'
    ],
    why: "With the right sidebar open, Details and the sidebar toggle move into the sidebar's header, and the bottom panel button stays at the right end of the main area's top-right tab strip, as in the prototype.",
    onConflict:
      "Keep upstream's version, then render {trailing ?? <TabStripSlotButtons shown={reserveClosedExplorerToggleSpace && rightSidebarOpen} />} where upstream renders {trailing}."
  },
  {
    file: 'src/renderer/src/components/icons/SidebarToggleIcon.tsx',
    contains: [
      "import { PanelRight } from 'lucide-react'",
      '<PanelRight size={size} aria-hidden className={className} />'
    ],
    why: 'The right sidebar toggle is an outline panel with a thin line on the right, the same lucide style as the Details and bottom panel buttons beside it.',
    onConflict:
      "Keep upstream's version, then return lucide's PanelRight for side 'right' before the svg."
  },
  {
    file: 'src/shared/keybindings/definitions-core-4.ts',
    contains: ["id: 'bottomPanel.toggle'", "defaultBindings: platformBindings(['Ctrl+Backquote'])"],
    why: 'Ctrl+` (Ctrl on macOS too) opens and closes the bottom terminal panel. The renderer handles it in passero/bottom-panel/bottom-panel-shortcut.ts, ahead of terminals and composers.',
    onConflict:
      "Keep upstream's version, then add the bottomPanel.toggle definition back with Ctrl+Backquote."
  },
  {
    file: 'src/shared/keybindings/types.ts',
    contains: ["| 'bottomPanel.toggle'"],
    why: 'The bottom panel keybinding id.',
    onConflict: "Keep upstream's version, then add 'bottomPanel.toggle' back to KeybindingActionId."
  },
  {
    file: 'src/renderer/src/components/settings/shortcuts/keybinding-title-copy.ts',
    contains: ["translate('keybindings.title.bottomPanelToggle', 'Toggle bottom panel')"],
    why: 'Settings › Shortcuts shows the bottom panel title.',
    onConflict: "Keep upstream's version, then add the bottomPanel.toggle title entry back."
  },
  {
    file: 'src/main/browser/guest-lifecycle/input/shortcuts/browser-guest-tab-shortcut.ts',
    contains: ["keybindingMatchesAction('bottomPanel.toggle', input, platform, keybindings)"],
    why: 'Ctrl+` is caught in the renderer, so a focused browser page hands it back to the app like a tab shortcut; without this the page swallows it.',
    onConflict:
      "Keep upstream's version, then OR keybindingMatchesAction('bottomPanel.toggle', input, platform, keybindings) onto what matchesGuestTabShortcut returns."
  },
  {
    file: 'src/renderer/src/hooks/app-commands/workspace-shortcut-ipc-bridge.ts',
    contains: [
      "import { registerBottomPanelShortcut } from '@/passero/bottom-panel/bottom-panel-shortcut'",
      'registerBottomPanelShortcut(unsubs)'
    ],
    why: 'Registers the Ctrl+` listener with the app keyboard router.',
    onConflict:
      "Keep upstream's version, then call registerBottomPanelShortcut(unsubs) at the top of registerWorkspaceShortcutIpcBridge."
  },
  {
    file: 'config/build-plugins/main-chunk-budget-guard.ts',
    contains: ["'orca-profiles/profile-index-store': 3008 * 1024"],
    why: "The keybinding table is in this worker's static closure. Passero's chat.new and bottomPanel.toggle entries added 427 bytes, and the release's rebrand adds 453, so the closure measured 3072207 bytes against a 3072000 budget (Passero ticket 15).",
    onConflict:
      "Keep upstream's version. If upstream's budget for orca-profiles/profile-index-store is still under 3008 * 1024, raise it to 3008 * 1024; if upstream already allows more, keep upstream's number and drop this hook."
  }
]
