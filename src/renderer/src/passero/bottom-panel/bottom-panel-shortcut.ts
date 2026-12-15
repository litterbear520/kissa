import { useAppStore } from '@/store'
import { addAppKeyListener, removeAppKeyListener } from '@/lib/keyboard/app-keyboard-router'
import { getShortcutPlatform } from '@/lib/keyboard/shortcut-platform'
import { isModalBackdropShown } from '@/lib/overlay-interaction/visible-overlay'
import { isTabWindow } from '@/lib/workspace/ownership/window-ownership-client'
import { selectWorktreeCreationSurfaceShown } from '@/lib/workspace/creation/worktree-creation-surface'
import { keybindingMatchesAction } from '../../../../shared/keybindings/matching'
import { isBotPage } from '@/components/bots/bot-workspace'
import { toggleBottomPanel } from './bottom-panel-state'

/** The workspace whose main area this window shows, if any. */
export function shownWorkspaceId(): string | null {
  const state = useAppStore.getState()
  return state.activeView === 'terminal' &&
    state.activeWorktreeId !== null &&
    !selectWorktreeCreationSurfaceShown(state) &&
    !isBotPage(state.activeWorktreeId) &&
    !isTabWindow()
    ? state.activeWorktreeId
    : null
}

function onKeyDown(event: KeyboardEvent): void {
  if (
    event.defaultPrevented ||
    event.repeat ||
    event.isComposing ||
    isModalBackdropShown() ||
    !keybindingMatchesAction(
      'bottomPanel.toggle',
      event,
      getShortcutPlatform(),
      useAppStore.getState().keybindings
    )
  ) {
    return
  }
  const worktreeId = shownWorkspaceId()
  if (!worktreeId) {
    return
  }
  event.preventDefault()
  event.stopImmediatePropagation()
  toggleBottomPanel(worktreeId)
}

export function registerBottomPanelShortcut(unsubs: (() => void)[]): void {
  addAppKeyListener('keydown', onKeyDown)
  unsubs.push(() => removeAppKeyListener('keydown', onKeyDown))
}
