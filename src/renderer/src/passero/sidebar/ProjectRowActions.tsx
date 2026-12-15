import React from 'react'
import { useTranslation } from 'react-i18next'
import { Ellipsis, SquarePen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { DropdownMenu, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { useLatchedOpen } from '@/app-shell/root-surfaces/use-latched-open'
import { RepoHeaderCreateWorkspaceButton } from '@/components/sidebar/worktree-list/rows/repo-header-project-actions'
import {
  handleRepoHeaderActionPointerDown,
  stopRepoHeaderKeyboardToggle
} from '@/components/sidebar/worktree-list/rows/header-event-guards'
import { newChatEntriesShown, openNewChat, projectRefOf } from '@/passero/home/new-chat-target'
import {
  ProjectRowMenuContent,
  useProjectRowMenu,
  type ProjectRowMenuProps
} from './ProjectRowMenu'

export const ProjectRowActions = React.memo(function ProjectRowActions(): React.JSX.Element {
  const t = useTranslate()
  useTranslation()
  const props = useProjectRowMenu().menu
  const newChatLabel = t('passero.sidebar.newChat', 'New chat')
  return (
    <>
      <ProjectMenu {...props} />
      {newChatEntriesShown() ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              className="size-5 shrink-0"
              data-repo-header-action=""
              aria-label={newChatLabel}
              onKeyDown={stopRepoHeaderKeyboardToggle}
              onPointerDown={handleRepoHeaderActionPointerDown}
              onClick={(event) => {
                event.preventDefault()
                event.stopPropagation()
                openNewChat({ kind: 'project', project: projectRefOf(props.repo) })
              }}
            >
              <SquarePen className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            {newChatLabel}
          </TooltipContent>
        </Tooltip>
      ) : (
        // Other windows cannot show the new chat page, so the row keeps Orca's own + (New workspace).
        <RepoHeaderCreateWorkspaceButton
          repo={props.repo}
          label={props.label}
          pinHost={props.pinHost}
          hostLocalized={props.hostLocalized}
          onCreateForRepo={props.actions.onCreateForRepo}
        />
      )}
    </>
  )
})

function ProjectMenu(props: ProjectRowMenuProps): React.JSX.Element {
  const t = useTranslate()
  const { buttonMenuOpen, onButtonOpenChange, windowEntries } = useProjectRowMenu()
  const hasOpened = useLatchedOpen(buttonMenuOpen)
  return (
    <DropdownMenu modal={false} open={buttonMenuOpen} onOpenChange={onButtonOpenChange}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              className="size-5 shrink-0"
              data-repo-header-action=""
              aria-label={t(
                'auto.components.sidebar.WorktreeList.609633a9e6',
                'Project actions for {{value0}}',
                { value0: props.label }
              )}
              onClick={(event) => event.stopPropagation()}
              onKeyDown={stopRepoHeaderKeyboardToggle}
              onPointerDown={handleRepoHeaderActionPointerDown}
            >
              <Ellipsis className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6}>
          {t('auto.components.sidebar.WorktreeList.2ef41bf9a7', 'Project actions')}
        </TooltipContent>
      </Tooltip>
      {hasOpened ? <ProjectRowMenuContent {...props} windowEntries={windowEntries} /> : null}
    </DropdownMenu>
  )
}
