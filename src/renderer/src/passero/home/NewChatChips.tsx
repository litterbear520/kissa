import { cn } from '@/lib/class-names'
import type { ReactNode } from 'react'
import {
  Check,
  ChevronDown,
  Folder,
  FolderPlus,
  GitBranch,
  Laptop,
  Plus,
  Server
} from 'lucide-react'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useShallow } from '@/store/shallow'
import type { Repo } from '../../../../shared/repository/repo-types'
import { getTranslatedExecutionHostLabel } from '@/runtime/hosts/display/execution-host-label'
import { selectExecutionHostDisplayLabel } from '@/runtime/hosts/display/execution-host-display-label'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import {
  findProject,
  projectRefOf,
  projectWorkspaces,
  type NewChatLocation,
  type ProjectRef
} from './new-chat-target'

const ICON = 'size-3.5'

function Chip({
  icon,
  label,
  accent = false
}: {
  icon: ReactNode
  label: string
  accent?: boolean
}): React.JSX.Element {
  const tone = accent ? 'text-primary' : undefined
  return (
    <DropdownMenuTrigger asChild>
      <Button type="button" variant="ghost-muted" size="xs" className="min-w-0">
        {icon}
        <span className={cn('truncate', tone)}>{label}</span>
        <ChevronDown className={cn('size-3 opacity-60', tone)} />
      </Button>
    </DropdownMenuTrigger>
  )
}

const checked = (on: boolean, className?: string): ReactNode =>
  on ? <Check className={cn('ml-auto size-3.5', className)} /> : null

const sameProject = (a: ProjectRef | null, b: ProjectRef): boolean =>
  a !== null && a.repoId === b.repoId && a.hostId === b.hostId

const sharesIdWithAnotherHost = (repos: readonly Repo[], repo: Repo): boolean =>
  repos.some((other) => other !== repo && other.id === repo.id)

export function ProjectChip({
  project,
  onChange
}: {
  project: ProjectRef | null
  onChange: (project: ProjectRef) => void
}): React.JSX.Element {
  const t = useTranslate()
  const repos = useAppStore((state) => state.repos)
  const addProject = (): void => appStoreActions.openModal('add-repo')
  const addLabel = t('passero.home.addProject', 'Add project')
  if (repos.length === 0) {
    return (
      <Button type="button" variant="ghost-muted" size="xs" onClick={addProject}>
        <FolderPlus className={ICON} />
        {addLabel}
      </Button>
    )
  }
  const current = project ? findProject({ repos }, project) : undefined
  return (
    <DropdownMenu modal={false}>
      <Chip icon={<Folder className={ICON} />} label={current?.displayName ?? addLabel} />
      <DropdownMenuContent align="start" className="w-60">
        {repos.map((repo) => {
          const ref = projectRefOf(repo)
          return (
            <DropdownMenuItem key={`${ref.hostId}:${ref.repoId}`} onSelect={() => onChange(ref)}>
              <Folder />
              <span className="truncate">{repo.displayName}</span>
              {sharesIdWithAnotherHost(repos, repo) ? hostIcon(ref.hostId) : null}
              {checked(sameProject(project, ref))}
            </DropdownMenuItem>
          )
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={addProject}>
          <FolderPlus />
          {addLabel}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function LocationChip({
  project,
  allowNew,
  location,
  onChange
}: {
  project: ProjectRef
  allowNew: boolean
  location: NewChatLocation
  onChange: (location: NewChatLocation) => void
}): React.JSX.Element {
  const t = useTranslate()
  const worktrees = useAppStore(useShallow((state) => projectWorkspaces(state, project)))
  const fixedName = useAppStore((state) =>
    location.kind === 'workspace'
      ? state.getKnownWorktreeById(location.workspace.worktreeId, location.workspace.hostId)
          ?.displayName
      : undefined
  )
  const newLabel = t('passero.home.newWorkspace', 'New workspace')
  const isNew = location.kind === 'new-workspace'
  const current =
    location.kind === 'workspace'
      ? worktrees.find((worktree) => worktree.id === location.workspace.worktreeId)
      : undefined
  if (!allowNew) {
    return (
      <Button type="button" variant="ghost-muted" size="xs" className="pointer-events-none">
        <GitBranch className={ICON} />
        <span className="truncate">{fixedName}</span>
      </Button>
    )
  }
  return (
    <DropdownMenu modal={false}>
      <Chip
        icon={
          current ? (
            <GitBranch className={ICON} />
          ) : (
            <Plus className={cn(ICON, isNew && 'text-primary')} />
          )
        }
        label={current?.displayName ?? newLabel}
        accent={isNew}
      />
      <DropdownMenuContent align="start" className="w-64">
        {worktrees.map((worktree) => (
          <DropdownMenuItem
            key={worktree.id}
            onSelect={() =>
              onChange({
                kind: 'workspace',
                workspace: { worktreeId: worktree.id, hostId: project.hostId }
              })
            }
          >
            <GitBranch />
            <span className="truncate">{worktree.displayName}</span>
            {checked(
              location.kind === 'workspace' && location.workspace.worktreeId === worktree.id,
              'text-primary'
            )}
          </DropdownMenuItem>
        ))}
        {worktrees.length ? <DropdownMenuSeparator /> : null}
        <DropdownMenuItem onSelect={() => onChange({ kind: 'new-workspace' })}>
          <Plus />
          {newLabel}
          {checked(location.kind === 'new-workspace', 'text-primary')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function hostIcon(hostId: ExecutionHostId | null | undefined): ReactNode {
  return hostId && hostId !== LOCAL_EXECUTION_HOST_ID ? (
    <Server className={ICON} />
  ) : (
    <Laptop className={ICON} />
  )
}

export function WorkspaceHostChip({
  hostId
}: {
  hostId: ExecutionHostId | undefined
}): React.JSX.Element {
  const t = useTranslate()
  const label = useAppStore((state) =>
    hostId
      ? selectExecutionHostDisplayLabel(state, hostId, { t })
      : getTranslatedExecutionHostLabel(hostId, t)
  )
  return (
    <span className="inline-flex h-6 min-w-0 items-center gap-1.5 px-2 text-xs text-muted-foreground">
      {hostIcon(hostId)}
      <span className="truncate">{label}</span>
    </span>
  )
}

export type HostOption = { id: string; hostId: ExecutionHostId; label: string }

export function NewWorkspaceHostChip({
  options,
  selectedId,
  onChange
}: {
  options: readonly HostOption[]
  selectedId: string | null
  onChange: (id: string) => void
}): React.JSX.Element | null {
  const current = options.find((option) => option.id === selectedId) ?? options[0]
  if (!current) {
    return null
  }
  return (
    <DropdownMenu modal={false}>
      <Chip icon={hostIcon(current.hostId)} label={current.label} />
      <DropdownMenuContent align="start" className="w-60">
        {options.map((option) => (
          <DropdownMenuItem key={option.id} onSelect={() => onChange(option.id)}>
            {hostIcon(option.hostId)}
            <span className="truncate">{option.label}</span>
            {checked(option.id === current.id)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
