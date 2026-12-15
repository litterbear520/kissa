import React, { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { FolderOpen, GitBranchPlus, SquarePen } from 'lucide-react'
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
import {
  getLocalPathOpenOwnerForRoute,
  isRevealOrEditorOpenBlocked
} from '@/lib/files/os-open/local-path-open-guard'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { useLatchedOpen } from '@/app-shell/root-surfaces/use-latched-open'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import type { RepoHeaderProjectActions } from '@/components/sidebar/worktree-list/rows/repo-header-project-actions'
import { getRepoHeaderCreateState } from '@/components/sidebar/worktree-list/rows/repo-header-create-state'
import {
  getProjectHeaderWindowEntries,
  type ResolvedProjectWindowEntry
} from '@/components/sidebar/worktree-list/rows/RepoHeaderWindowMenuItems'
import { newChatEntriesShown, openNewChat, projectRefOf } from '@/passero/home/new-chat-target'
import { ProjectFolderIcon } from './ProjectFolderIcon'
import type { ProjectGroup } from '../../../../shared/project/groups/project-group-types'
import type { Repo } from '../../../../shared/repository/repo-types'

const LazyProjectActionsMenuContent = lazyWithRetry(
  () =>
    import('@/components/sidebar/worktree-list/rows/RepoHeaderProjectActionsMenuContent').then(
      (module) => ({ default: module.RepoHeaderProjectActionsMenuContent })
    ),
  { reloadKey: 'passero-project-row-actions-menu-content' }
)

export type ProjectRowMenuProps = {
  repo: Repo
  hostRepos?: ReadonlyMap<string, Repo>
  label: string
  projectGroups: readonly ProjectGroup[]
  actions: RepoHeaderProjectActions
  pinHost: boolean
  hostLocalized: boolean
}

type ProjectRowMenuState = {
  readonly menu: ProjectRowMenuProps
  readonly buttonMenuOpen: boolean
  readonly onButtonOpenChange: (open: boolean) => void
  readonly windowEntries: readonly ResolvedProjectWindowEntry[] | null
}

const ProjectRowMenuContext = createContext<ProjectRowMenuState | null>(null)

export function useProjectRowMenu(): ProjectRowMenuState {
  const menu = useContext(ProjectRowMenuContext)
  if (!menu) {
    throw new Error('ProjectRowActions must sit inside ProjectRowMenuScope')
  }
  return menu
}

function ProjectRowLeadingItems({
  repo,
  label,
  actions,
  pinHost,
  hostLocalized
}: ProjectRowMenuProps): React.JSX.Element {
  const t = useTranslate()
  const sshGate = useRepoSshGate(repo)
  const createState = getRepoHeaderCreateState({ repo, label, sshGate }, t)
  const revealOwner =
    repo.executionHostId ?? getLocalPathOpenOwnerForRoute({ connectionId: repo.connectionId })
  return (
    <>
      <DropdownMenuLabel className="w-64 min-w-0">
        <div className="flex min-w-0 flex-col gap-1">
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
        </div>
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      {newChatEntriesShown() ? (
        <DropdownMenuItem
          onSelect={() => openNewChat({ kind: 'project', project: projectRefOf(repo) })}
        >
          <SquarePen className="size-3.5" />
          {t('passero.sidebar.newChat', 'New chat')}
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuItem
        disabled={createState?.disabled}
        onSelect={() => actions.onCreateForRepo(repo, { pinHost, hostLocalized })}
      >
        <GitBranchPlus className="size-3.5" />
        {t('passero.sidebar.newWorkspaceEllipsis', 'New workspace…')}
      </DropdownMenuItem>
      {!isWebClientLocation() && !isRevealOrEditorOpenBlocked(revealOwner) ? (
        <DropdownMenuItem onSelect={() => void revealInFileManager(repo.path, revealOwner)}>
          <FolderOpen className="size-3.5" />
          {getRevealInFileManagerLabel(t)}
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuSeparator />
    </>
  )
}

/** The project row's menu, the same from ⋯ and from a right-click. */
export function ProjectRowMenuContent(
  props: ProjectRowMenuProps & {
    windowEntries: readonly ResolvedProjectWindowEntry[] | null
    align?: 'start' | 'end'
    sideOffset?: number
  }
): React.JSX.Element {
  const { repo, hostRepos, label, projectGroups, actions, windowEntries, align, sideOffset } = props
  return (
    <React.Suspense fallback={null}>
      <LazyProjectActionsMenuContent
        repo={repo}
        hostRepos={hostRepos}
        label={label}
        projectGroups={projectGroups}
        actions={actions}
        resolvedWindowEntries={windowEntries}
        leadingItems={<ProjectRowLeadingItems {...props} />}
        {...(align ? { align } : {})}
        {...(sideOffset !== undefined ? { sideOffset } : {})}
      />
    </React.Suspense>
  )
}

/** Right-click opens the menu at the pointer; the menu key and Shift+F10 open it from ⋯. */
export function ProjectRowMenuScope({
  menu,
  children
}: {
  menu: ProjectRowMenuProps | null
  children: React.ReactNode
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [anchorPoint, setAnchorPoint] = useState<{ x: number; y: number } | null>(null)
  const [windowEntries, setWindowEntries] = useState<readonly ResolvedProjectWindowEntry[] | null>(
    null
  )
  const hasOpenedContextMenu = useLatchedOpen(open && anchorPoint !== null)
  const repo = menu?.repo
  const hostRepos = menu?.hostRepos

  const requestOpen = useCallback(
    (point: { x: number; y: number } | null): void => {
      if (!repo) {
        return
      }
      setWindowEntries(getProjectHeaderWindowEntries(repo, hostRepos))
      setAnchorPoint(point)
      setOpen(true)
    },
    [hostRepos, repo]
  )
  const handleOpenChange = useCallback(
    (nextOpen: boolean): void => {
      if (!nextOpen) {
        setOpen(false)
        setAnchorPoint(null)
        setWindowEntries(null)
        return
      }
      requestOpen(null)
    },
    [requestOpen]
  )
  const buttonMenuOpen = open && anchorPoint === null
  const state = useMemo<ProjectRowMenuState | null>(
    () =>
      menu ? { menu, buttonMenuOpen, onButtonOpenChange: handleOpenChange, windowEntries } : null,
    [menu, buttonMenuOpen, handleOpenChange, windowEntries]
  )

  if (!menu || !state) {
    return <>{children}</>
  }

  const handleContextMenu = (event: React.MouseEvent<HTMLDivElement>): void => {
    event.preventDefault()
    event.stopPropagation()
    if (event.clientX === 0 && event.clientY === 0) {
      requestOpen(null)
      return
    }
    const bounds = event.currentTarget.getBoundingClientRect()
    requestOpen({ x: event.clientX - bounds.left, y: event.clientY - bounds.top })
  }

  return (
    <ProjectRowMenuContext.Provider value={state}>
      <div className="relative" onContextMenu={handleContextMenu}>
        {children}
        {anchorPoint !== null ? (
          <DropdownMenu modal={false} open={open} onOpenChange={handleOpenChange}>
            <DropdownMenuTrigger asChild>
              <button
                aria-hidden
                tabIndex={-1}
                className="pointer-events-none absolute size-px opacity-0"
                style={{ left: anchorPoint.x, top: anchorPoint.y }}
              />
            </DropdownMenuTrigger>
            {hasOpenedContextMenu ? (
              <ProjectRowMenuContent
                {...menu}
                windowEntries={windowEntries}
                align="start"
                sideOffset={0}
              />
            ) : null}
          </DropdownMenu>
        ) : null}
      </div>
    </ProjectRowMenuContext.Provider>
  )
}
