import { File, FileDiff, Globe, Plus, SquareTerminal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useState } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { NewChatPlusAction } from '@/passero/home/new-chat-launch'

export type PasseroPlusWorkspace = {
  run: (action: NewChatPlusAction) => void
  terminalDisabled?: boolean
  browserDisabled?: boolean
  changesDisabled?: boolean
}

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
  workspace?: PasseroPlusWorkspace | null
  variant?: 'ghost' | 'ghost-muted'
  side?: 'top' | 'bottom'
  className?: string
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const [hinted, setHinted] = useState(false)
  const label = t('passero.home.add', 'Add')
  return (
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      <Tooltip open={hinted && !open} onOpenChange={setHinted}>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant={variant}
              size="icon-sm"
              aria-label={label}
              data-passero-plus-menu=""
              className={className}
            >
              <Plus className="size-4" />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={4}>
          {label}
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent side={side} align="start" className="w-56">
        <DropdownMenuItem disabled={attachDisabled} onSelect={onAttach}>
          <File />
          {t('passero.home.addFiles', 'Add files or images')}
        </DropdownMenuItem>
        {workspace ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={workspace.terminalDisabled}
              onSelect={() => workspace.run('terminal')}
            >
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
