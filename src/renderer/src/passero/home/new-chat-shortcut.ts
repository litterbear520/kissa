import { useAppStore } from '@/store'
import { addAppKeyListener, removeAppKeyListener } from '@/lib/keyboard/app-keyboard-router'
import { getShortcutPlatform } from '@/lib/keyboard/shortcut-platform'
import { isModalBackdropShown } from '@/lib/overlay-interaction/visible-overlay'
import { keybindingMatchesAction } from '../../../../shared/keybindings/matching'
import { openNewChat } from './new-chat-target'

// The app router listens in the window's capture phase, so this runs before a terminal or composer takes the key.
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
  addAppKeyListener('keydown', onKeyDown)
  unsubs.push(() => removeAppKeyListener('keydown', onKeyDown))
}
