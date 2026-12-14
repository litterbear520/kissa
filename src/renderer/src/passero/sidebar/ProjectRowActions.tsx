import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Ellipsis, FolderOpen, GitBranchPlus, SquarePen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { useRepoSshGate } from '@/lib/workspace/catalog/use-repo-ssh-gate'
import {
  getRevealInFileManagerLabel,
  revealInFileManager
} from '@/lib/files/os-open/reveal-in-file-manager'
import { getLocalPathOpenOwnerForRoute } from '@/lib/files/os-open/local-path-open-guard'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { useLatchedOpen } from '@/app-shell/root-surfaces/use-latched-open'
import type { RepoHeaderProjectActions } from '@/components/sidebar/worktree-list/rows/repo-header-project-actions'
import { REPO_HEADER_ACTION_BUTTON_CLASS } from '@/components/sidebar/worktree-list/rows/repo-header-action-button-class'
import { getRepoHeaderCreateState } from '@/components/sidebar/worktree-list/rows/repo-header-create-state'
import {
  handleRepoHeaderActionPointerDown,
  stopRepoHeaderKeyboardToggle
} from '@/components/sidebar/worktree-list/rows/header-event-guards'
import { ProjectFolderIcon } from './ProjectFolderIcon'
import { startNewChatInProject } from './new-chat-targets'
import type { ProjectGroup } from '../../../../shared/project/groups/project-group-types'
import type { Repo } from '../../../../shared/repository/repo-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'

const LazyProjectActionsMenuContent = lazyWithRetry(
  () =>
    import('@/components/sidebar/worktree-list/rows/RepoHeaderProjectActionsMenuContent').then(
      (module) => ({ default: module.RepoHeaderProjectActionsMenuContent })
    ),
  { reloadKey: 'passero-project-row-actions-menu-content' }
)

type Props = {
  repo: Repo
  hostRepos?: ReadonlyMap<string, Repo>
  label: string
  projectGroups: readonly ProjectGroup[]
  actions: RepoHeaderProjectActions
  pinHost: boolean
  hostLocalized: boolean
}

/** Project row hover actions: `⋯` (every project action, led by new chat and new workspace) and new chat. */
export const ProjectRowActions = React.memo(function ProjectRowActions(
  props: Props
): React.JSX.Element {
  const t = useTranslate()
  // Memoized: subscribe so a language change still repaints its labels.
  useTranslation()
  const newChatLabel = t('passero.sidebar.newChat', 'New chat')
  return (
    <>
      <ProjectMenu {...props} newChatLabel={newChatLabel} />
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className={REPO_HEADER_ACTION_BUTTON_CLASS}
            data-repo-header-action=""
            aria-label={newChatLabel}
            onKeyDown={stopRepoHeaderKeyboardToggle}
            onPointerDown={handleRepoHeaderActionPointerDown}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              startNewChat(props)
            }}
          >
            <SquarePen className="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6}>
          {newChatLabel}
        </TooltipContent>
      </Tooltip>
    </>
  )
})

// Before the project's worktrees load, New chat falls back to New workspace for the project.
function startNewChat({
  repo,
  actions,
  pinHost,
  hostLocalized
}: Pick<Props, 'repo' | 'actions' | 'pinHost' | 'hostLocalized'>): void {
  if (!startNewChatInProject(repo)) {
    actions.onCreateForRepo(repo, { pinHost, hostLocalized })
  }
}

function ProjectMenu({
  repo,
  hostRepos,
  label,
  projectGroups,
  actions,
  pinHost,
  hostLocalized,
  newChatLabel
}: Props & { newChatLabel: string }): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const hasOpened = useLatchedOpen(open)
  const sshGate = useRepoSshGate(repo)
  const createState = getRepoHeaderCreateState({ repo, label, sshGate }, t)
  const revealOwner =
    repo.executionHostId ?? getLocalPathOpenOwnerForRoute({ connectionId: repo.connectionId })
  const leading = (
    <>
      <DropdownMenuLabel className="flex w-64 min-w-0 flex-col gap-1 py-1.5">
        <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-foreground">
          <ProjectFolderIcon open />
          <span className="truncate">{label}</span>
        </span>
        {/* rtl ellipsizes the start, so the project's own folder stays readable. */}
        <span
          dir="rtl"
          className="truncate text-left font-mono text-xs font-normal"
          title={repo.path}
        >
          <bdi>{repo.path}</bdi>
        </span>
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={() => startNewChat({ repo, actions, pinHost, hostLocalized })}>
        <SquarePen className="size-3.5" />
        {newChatLabel}
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={createState?.disabled}
        onSelect={() => actions.onCreateForRepo(repo, { pinHost, hostLocalized })}
      >
        <GitBranchPlus className="size-3.5" />
        {t('passero.sidebar.newWorkspaceEllipsis', 'New workspace…')}
      </DropdownMenuItem>
      {revealOwner === LOCAL_EXECUTION_HOST_ID ? (
        <DropdownMenuItem onSelect={() => void revealInFileManager(repo.path, revealOwner)}>
          <FolderOpen className="size-3.5" />
          {getRevealInFileManagerLabel(t)}
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuSeparator />
    </>
  )
  return (
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className={REPO_HEADER_ACTION_BUTTON_CLASS}
              data-repo-header-action=""
              aria-label={t(
                'auto.components.sidebar.WorktreeList.609633a9e6',
                'Project actions for {{value0}}',
                { value0: label }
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
      {hasOpened ? (
        <React.Suspense fallback={null}>
          <LazyProjectActionsMenuContent
            repo={repo}
            hostRepos={hostRepos}
            label={label}
            projectGroups={projectGroups}
            actions={actions}
            leading={leading}
          />
        </React.Suspense>
      ) : null}
    </DropdownMenu>
  )
}
