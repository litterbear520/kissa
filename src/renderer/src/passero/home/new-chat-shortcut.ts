import { useAppStore } from '@/store'
import { addAppKeyListener, removeAppKeyListener } from '@/lib/keyboard/app-keyboard-router'
import { getShortcutPlatform } from '@/lib/keyboard/shortcut-platform'
import { isModalBackdropShown } from '@/lib/overlay-interaction/visible-overlay'
import { keybindingMatchesAction } from '../../../../shared/keybindings/matching'
import { newChatEntriesShown, openNewChat } from './new-chat-target'
import { passeroKeepsEmptyWorkspaces } from './empty-workspace-policy'

function onKeyDown(event: KeyboardEvent): void {
  if (
    event.defaultPrevented ||
    event.repeat ||
    event.isComposing ||
    isModalBackdropShown() ||
    !keybindingMatchesAction(
      'chat.new',
      event,
      getShortcutPlatform(),
      useAppStore.getState().keybindings
    )
  ) {
    return
  }
  event.preventDefault()
  event.stopImmediatePropagation()
  openNewChat({ kind: 'default' })
}

export function registerNewChatShortcut(unsubs: (() => void)[]): void {
  if (!passeroKeepsEmptyWorkspaces() || !newChatEntriesShown()) {
    return
  }
  addAppKeyListener('keydown', onKeyDown)
  unsubs.push(() => removeAppKeyListener('keydown', onKeyDown))
}
