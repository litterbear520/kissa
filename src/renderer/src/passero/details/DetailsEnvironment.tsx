import React, { useCallback, useState, useSyncExternalStore } from 'react'
import { CalendarClock, CircleDot, FolderOpen, GitBranch, Pencil, StickyNote } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { HostRowIcon } from '@/components/host-picker/host-row-icon'
import { WorktreeOpenInMenuItems } from '@/components/sidebar/workspace-actions/open/WorktreeOpenInMenu'
import { openLinkedUrlInWorkspaceBrowser } from '@/components/sidebar/workspace-card/details/worktree-card-linked-url-open'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { getRouteForLocalPathOpenOwner } from '@/lib/files/os-open/local-path-open-guard'
import { getWorkspaceFileRevealOwner } from '@/lib/files/os-open/reveal-in-file-manager'
import {
  getExecutionHostIdForWorktree,
  runtimeEnvironmentIdOrLocalUnlessTwin
} from '@/lib/workspace/ownership/worktree-runtime-owner'
import { getTranslatedExecutionHostLabel } from '@/runtime/hosts/display/execution-host-label'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { useRepoById } from '@/store/repos/use-repository-catalog'
import { appRuntimeStatusSubscriptions } from '@/store/slices/runtime-status/views/runtime-status-owner'
import { runtimeStatusForOverall } from '../../../../shared/remote-runtime/host-status/runtime-host-connection-state'
import type { SshConnectionStatus } from '../../../../shared/remote-runtime/ssh/ssh-types'
import type { Worktree } from '../../../../shared/worktree/types'
import { parseExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { getReadonlyWorkspaceAttachments } from '../../../../shared/workspace-attachments/workspace-attachments'
import { FolderClosedIcon } from '../sidebar/ProjectFolderIcon'
import { DetailsRow, DetailsRowIconButton, ShowMoreList } from './details-rows'

type HostState = 'connected' | 'connecting' | 'disconnected'

const HOST_DOT_CLASS_NAME: Record<HostState, string> = {
  connected: 'bg-status-success',
  connecting: 'bg-status-warning',
  disconnected: 'bg-muted-foreground'
}

function useRuntimeHostState(environmentId: string | null): HostState {
  const subscribe = useCallback(
    (listener: () => void) =>
      appRuntimeStatusSubscriptions().subscribeConnection(environmentId, listener),
    [environmentId]
  )
  const getSnapshot = useCallback(
    () =>
      runtimeStatusForOverall(appRuntimeStatusSubscriptions().getConnectionSnapshot(environmentId)),
    [environmentId]
  )
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

function sshHostState(status: SshConnectionStatus | undefined): HostState {
  if (status === 'connected') {
    return 'connected'
  }
  return status === 'connecting' || status === 'reconnecting' || status === 'deploying-relay'
    ? 'connecting'
    : 'disconnected'
}

function HostRow({ worktreeId }: { worktreeId: string }): React.JSX.Element {
  const t = useTranslate()
  const hostId = useAppStore((s) => getExecutionHostIdForWorktree(s, worktreeId))
  const host = parseExecutionHostId(hostId)
  const runtimeState = useRuntimeHostState(host?.kind === 'runtime' ? host.environmentId : null)
  const sshStatus = useAppStore((s) =>
    host?.kind === 'ssh' ? s.sshConnectionStates.get(host.targetId)?.status : undefined
  )
  const state =
    host?.kind === 'ssh'
      ? sshHostState(sshStatus)
      : host?.kind === 'runtime'
        ? runtimeState
        : 'connected'
  const label = {
    connected: t('passero.details.online', 'Online'),
    connecting: t('auto.components.sidebar.AddRepoHostSelector.connecting', 'Connecting'),
    disconnected: t('passero.details.offline', 'Offline')
  }[state]
  return (
    <DetailsRow icon={<HostRowIcon hostId={hostId} className="size-[15px] shrink-0" />}>
      <span className="min-w-0 flex-1 truncate">{getTranslatedExecutionHostLabel(hostId, t)}</span>
      <span
        role="img"
        aria-label={label}
        title={label}
        className={cn('size-[7px] shrink-0 rounded-full', HOST_DOT_CLASS_NAME[state])}
      />
    </DetailsRow>
  )
}

function ProjectRow({ worktree }: { worktree: Worktree }): React.JSX.Element {
  const t = useTranslate()
  const repo = useRepoById(worktree.repoId)
  const runtimeEnvironmentId = useAppStore((s) =>
    runtimeEnvironmentIdOrLocalUnlessTwin(s, worktree.id)
  )
  const openInOwner = useAppStore((s) =>
    getWorkspaceFileRevealOwner(s, worktree.id, {
      connectionId: repo?.connectionId,
      runtimeEnvironmentId
    })
  )
  const label = t('auto.components.sidebar.WorktreeOpenInMenu.8009ab69a6', 'Open in')
  const text = repo ? `${repo.displayName} · ${worktree.path}` : worktree.path
  return (
    <DetailsRow icon={<FolderClosedIcon size={15} />} title={worktree.path}>
      <span className="min-w-0 flex-1 truncate">{text}</span>
      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <DetailsRowIconButton label={label} reveal>
                <FolderOpen size={14} />
              </DetailsRowIconButton>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={4}>
            {label}
          </TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="end" className="w-52">
          <WorktreeOpenInMenuItems
            worktreePath={worktree.path}
            {...getRouteForLocalPathOpenOwner(openInOwner)}
            workspace={{ workspaceId: worktree.id }}
          />
        </DropdownMenuContent>
      </DropdownMenu>
    </DetailsRow>
  )
}

function BranchRow({ worktree }: { worktree: Worktree }): React.JSX.Element | null {
  const remote = useAppStore((s) => s.remoteStatusesByWorktree[worktree.id])
  const branch = worktree.branch.replace(/^refs\/heads\//, '')
  if (!branch) {
    return null
  }
  return (
    <DetailsRow icon={<GitBranch size={15} />}>
      <span className="min-w-0 truncate font-mono text-xs">{branch}</span>
      {remote?.ahead ? (
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">↑{remote.ahead}</span>
      ) : null}
      {remote?.behind ? (
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
          ↓{remote.behind}
        </span>
      ) : null}
    </DetailsRow>
  )
}

function editComment(worktree: Worktree): void {
  appStoreActions.openModal('edit-meta', {
    worktreeId: worktree.id,
    repoId: worktree.repoId,
    executionHostId: worktree.hostId,
    currentDisplayName: worktree.displayName,
    currentIssue: worktree.linkedIssue,
    currentPR: worktree.linkedPR,
    currentComment: worktree.comment,
    focus: 'comment'
  })
}

function CommentRow({ worktree }: { worktree: Worktree }): React.JSX.Element | null {
  const t = useTranslate()
  const [expanded, setExpanded] = useState(false)
  const comment = worktree.comment.trim()
  if (!comment) {
    return null
  }
  return (
    <DetailsRow
      icon={<StickyNote size={15} />}
      onClick={() => setExpanded((value) => !value)}
      expanded={expanded}
      alignTop={expanded}
      title={t('auto.components.sidebar.WorktreeCardMeta.93cbea12c2', 'Notes')}
    >
      <span className={cn('min-w-0 flex-1', expanded ? 'whitespace-pre-wrap py-1.5' : 'truncate')}>
        {expanded ? comment : comment.split('\n')[0]}
      </span>
      <DetailsRowIconButton
        label={t('auto.components.sidebar.WorktreeCardMeta.c7fa72ead0', 'Edit notes')}
        reveal
        onClick={(event) => {
          event.stopPropagation()
          editComment(worktree)
        }}
      >
        <Pencil size={14} />
      </DetailsRowIconButton>
    </DetailsRow>
  )
}

function openAutomation(worktree: Worktree): void {
  const provenance = worktree.automationProvenance
  if (!provenance) {
    return
  }
  const hostId = provenance.hostId ?? worktree.hostId
  appStoreActions.setPendingAutomationRunNavigation({
    automationId: provenance.automationId,
    runId: null,
    ...(hostId ? { hostId } : {})
  })
  appStoreActions.openAutomationsPage()
}

export function DetailsEnvironment({ worktree }: { worktree: Worktree }): React.JSX.Element {
  const t = useTranslate()
  const issues = getReadonlyWorkspaceAttachments(worktree).filter((item) => item.type === 'issue')
  return (
    <section className="border-b border-border pb-2.5">
      <h2 className="px-1 pb-1.5 text-xs font-normal text-muted-foreground">
        {t('passero.details.environment', 'Environment')}
      </h2>
      <HostRow worktreeId={worktree.id} />
      <ProjectRow worktree={worktree} />
      <BranchRow worktree={worktree} />
      <ShowMoreList
        rows={issues.map((issue) => {
          const url = issue.url
          return (
            <DetailsRow
              key={issue.url ?? `${issue.provider}:${issue.identifier ?? issue.number}`}
              icon={<CircleDot size={15} />}
              onClick={
                url ? () => void openLinkedUrlInWorkspaceBrowser(worktree.id, url) : undefined
              }
            >
              <span className="min-w-0 flex-1 truncate">
                <span className="font-medium">
                  {issue.identifier ??
                    issue.linearIdentifier ??
                    issue.jiraIdentifier ??
                    `#${issue.number}`}
                </span>
                {issue.title ? ` ${issue.title}` : null}
              </span>
            </DetailsRow>
          )
        })}
      />
      <CommentRow worktree={worktree} />
      {worktree.automationProvenance ? (
        <DetailsRow icon={<CalendarClock size={15} />} onClick={() => openAutomation(worktree)}>
          <span className="min-w-0 flex-1 truncate">
            {worktree.automationProvenance.automationNameSnapshot}
          </span>
        </DetailsRow>
      ) : null}
    </section>
  )
}
