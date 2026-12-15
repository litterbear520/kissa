import { SquarePen } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { useOptionalShortcutLabel } from '@/lib/keyboard/useShortcutLabel'
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut
} from '@/components/ui/dropdown-menu'
import { useAppStore } from '@/store'
import { newChatEntriesShown, openNewChat, workspaceHostOf } from './new-chat-target'
import { passeroKeepsEmptyWorkspaces } from './empty-workspace-policy'

export function NewChatMenuItem({ worktreeId }: { worktreeId: string }): React.JSX.Element | null {
  const t = useTranslate()
  const shortcut = useOptionalShortcutLabel('chat.new')
  if (!passeroKeepsEmptyWorkspaces() || !newChatEntriesShown()) {
    return null
  }
  return (
    <>
      <DropdownMenuItem
        onSelect={() =>
          openNewChat({
            kind: 'workspace',
            workspace: { worktreeId, hostId: workspaceHostOf(useAppStore.getState(), worktreeId) }
          })
        }
      >
        <SquarePen />
        {t('passero.home.newChat', 'New chat')}
        {shortcut ? <DropdownMenuShortcut>{shortcut}</DropdownMenuShortcut> : null}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
    </>
  )
}
