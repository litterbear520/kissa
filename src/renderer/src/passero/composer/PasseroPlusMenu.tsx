import { File, FileDiff, Globe, Plus, SquareTerminal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import type { NewChatPlusAction } from '@/passero/home/new-chat-launch'

export type PasseroPlusWorkspace = {
  run: (action: NewChatPlusAction) => void
  browserDisabled?: boolean
  changesDisabled?: boolean
}

/** The composer's +: attach files, or open a terminal, a browser or the changes in the chat's workspace. */
export function PasseroPlusMenu({
  onAttach,
  attachDisabled,
  workspace,
  variant = 'ghost',
  side = 'top',
  className
}: {
  onAttach: () => void
  attachDisabled?: boolean
  /** Absent where the chat has no workspace of its own, e.g. a bot's page: the menu only attaches. */
  workspace?: PasseroPlusWorkspace | null
  variant?: 'ghost' | 'ghost-muted'
  side?: 'top' | 'bottom'
  className?: string
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant={variant}
          size="icon-sm"
          aria-label={t('passero.home.add', 'Add')}
          data-passero-plus-menu=""
          className={className}
        >
          <Plus className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side={side} align="start" className="w-56">
        <DropdownMenuItem disabled={attachDisabled} onSelect={onAttach}>
          <File />
          {t('passero.home.addFiles', 'Add files or images')}
        </DropdownMenuItem>
        {workspace ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => workspace.run('terminal')}>
              <SquareTerminal />
              {t('passero.home.openTerminal', 'Open terminal')}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={workspace.browserDisabled}
              onSelect={() => workspace.run('browser')}
            >
              <Globe />
              {t('passero.home.openBrowser', 'Open browser')}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={workspace.changesDisabled}
              onSelect={() => workspace.run('changes')}
            >
              <FileDiff />
              {t('passero.home.viewChanges', 'View changes')}
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
