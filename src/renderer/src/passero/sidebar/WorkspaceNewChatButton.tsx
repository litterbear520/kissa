import React from 'react'
import { SquarePen } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { WorktreeCardController } from '@/components/sidebar/workspace-card/controller/use-worktree-card-controller'
import { getRepoExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { startNewChatInWorkspace } from './new-chat-targets'

export function WorkspaceNewChatButton({
  card
}: {
  card: WorktreeCardController
}): React.JSX.Element {
  const t = useTranslate()
  const label = t('passero.sidebar.newChat', 'New chat')
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          data-passero-workspace-new-chat=""
          onPointerDown={card.stopQuickActionPointerPropagation}
          onDoubleClick={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.preventDefault()
            event.stopPropagation()
            void startNewChatInWorkspace(
              card.worktree.id,
              card.worktree.hostId ?? (card.repo ? getRepoExecutionHostId(card.repo) : undefined)
            )
          }}
          className={cn(
            'inline-flex size-5 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors',
            'can-hover:hidden can-hover:group-hover/worktree-card:inline-flex can-hover:group-focus-within/worktree-card:inline-flex',
            'hover:bg-worktree-sidebar-foreground/10 hover:text-foreground'
          )}
          aria-label={label}
        >
          <SquarePen className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
