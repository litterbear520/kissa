import { SquarePen } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { useOptionalShortcutLabel } from '@/lib/keyboard/useShortcutLabel'
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut
} from '@/components/ui/dropdown-menu'
import { openNewChat } from './new-chat-target'

/** The tab bar + menu's first row: the new chat page for this workspace. */
export function NewChatMenuItem({ worktreeId }: { worktreeId: string }): React.JSX.Element {
  const t = useTranslate()
  const shortcut = useOptionalShortcutLabel('chat.new')
  return (
    <>
      <DropdownMenuItem onSelect={() => openNewChat({ kind: 'workspace', worktreeId })}>
        <SquarePen />
        {t('passero.home.newChat', 'New chat')}
        {shortcut ? <DropdownMenuShortcut>{shortcut}</DropdownMenuShortcut> : null}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
    </>
  )
}
