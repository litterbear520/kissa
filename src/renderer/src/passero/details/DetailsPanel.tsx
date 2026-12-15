import type React from 'react'
import { FileDiff } from 'lucide-react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { Button } from '@/components/ui/button'
import { getActiveChecksStatus } from '@/components/right-sidebar/checks-panel/status/active-checks-status'
import { summarizeChangeScopeEntries } from '@/components/right-sidebar/source-control/panel/change-scope'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { useRepoById } from '@/store/repos/use-repository-catalog'
import { useActiveWorktree } from '@/store/workspaces/selection/use-selected-worktree'
import { isFolderRepo } from '../../../../shared/repository/repo-kind'
import { physicalWorkspaceOf } from '../../../../shared/workspace/identity/person-workspace-key'
import { parseWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import type { Worktree } from '../../../../shared/worktree/types'
import { DetailsConnectorsSection, DetailsSubagentsSection } from './DetailsChatSections'
import { DetailsEnvironment } from './DetailsEnvironment'
import { DetailsRow, DetailsSectionRow } from './details-rows'
import { expandDetailsSection } from './details-state'

const DetailsChecksBody = lazy(() => import('./DetailsChecksBody'))
const PortsPanel = lazy(() => import('@/components/right-sidebar/ports/PortsPanel'))
const FolderWorkspaceWorktreesPanel = lazy(
  () => import('@/components/right-sidebar/folder-workspaces/FolderWorkspaceWorktreesPanel')
)
const FolderWorkspacePrChecksPanel = lazy(
  () =>
    import('@/components/right-sidebar/hosted-review/folder-checks/FolderWorkspacePrChecksPanel')
)

const CHECKS_DOT_CLASS_NAME = {
  success: 'bg-status-success',
  failure: 'bg-destructive',
  pending: 'bg-status-warning'
} as const

function ChecksSummary(): React.JSX.Element | null {
  const status = useAppStore(getActiveChecksStatus)
  if (status !== 'success' && status !== 'failure' && status !== 'pending') {
    return null
  }
  return (
    <span
      aria-hidden
      className={cn('size-[7px] shrink-0 rounded-full', CHECKS_DOT_CLASS_NAME[status])}
    />
  )
}

function hasLinkedReview(worktree: Worktree): boolean {
  return [
    worktree.linkedPR,
    worktree.linkedGitLabMR,
    worktree.linkedBitbucketPR,
    worktree.linkedAzureDevOpsPR,
    worktree.linkedGiteaPR
  ].some((linked) => linked != null)
}

function openSourceControl(): void {
  // A route to another tab leaves Details.
  appStoreActions.setRightSidebarTab('source-control')
}

function createPullRequest(): void {
  // The Checks panel holds the create-PR form.
  expandDetailsSection('checks')
  requestAnimationFrame(() =>
    document.querySelector('[data-details-section="checks"]')?.scrollIntoView({ block: 'start' })
  )
}

function LineCounts({ added, removed }: { added: number; removed: number }): React.JSX.Element {
  return (
    <span className="tabular-nums">
      <span className="text-[color:var(--git-decoration-added)]">+{added}</span>{' '}
      <span className="text-[color:var(--git-decoration-deleted)]">−{removed}</span>
    </span>
  )
}

function ChangesSection({
  worktree,
  canCreatePullRequest
}: {
  worktree: Worktree
  canCreatePullRequest: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const entries = useAppStore((s) => s.gitStatusByWorktree[worktree.id])
  const hasReview =
    useAppStore((s) => getActiveChecksStatus(s) !== null) || hasLinkedReview(worktree)
  const summary = entries ? summarizeChangeScopeEntries(entries) : null
  if (!summary || summary.files === 0) {
    return null
  }
  const value = summary.lines ? (
    <LineCounts added={summary.lines.added} removed={summary.lines.removed} />
  ) : (
    t('passero.rightSidebar.changedFiles', '{{count}} changed files', {
      count: summary.files,
      defaultValue_one: '{{count}} changed file'
    })
  )
  return (
    <DetailsSectionRow
      section="changes"
      title={t('passero.details.changes', 'Changes')}
      summary={<span className="text-xs text-muted-foreground">{value}</span>}
    >
      <DetailsRow icon={<FileDiff size={14} />} onClick={openSourceControl}>
        <span className="min-w-0 flex-1 truncate text-xs">{value}</span>
        {canCreatePullRequest && !hasReview ? (
          <Button
            type="button"
            variant="outline"
            size="xs"
            className="shrink-0"
            onClick={(event) => {
              event.stopPropagation()
              createPullRequest()
            }}
          >
            {t('passero.details.createPullRequest', 'Create PR')}
          </Button>
        ) : null}
      </DetailsRow>
    </DetailsSectionRow>
  )
}

function DetailsSections({ worktree }: { worktree: Worktree }): React.JSX.Element {
  const t = useTranslate()
  const repo = useRepoById(worktree.repoId)
  const isFolderWorkspace = parseWorkspaceKey(physicalWorkspaceOf(worktree.id))?.type === 'folder'
  const hasMultiRepoGitMembers =
    Boolean(worktree.taskFolderRoot) &&
    (worktree.taskFolderMembers?.some((member) => member.kind === 'git') ?? false)
  const isFolder =
    isFolderWorkspace || (repo ? isFolderRepo(repo) && !hasMultiRepoGitMembers : false)
  return (
    <>
      <ChangesSection worktree={worktree} canCreatePullRequest={!isFolder} />
      <DetailsConnectorsSection />
      {isFolder ? null : (
        <DetailsSectionRow
          section="checks"
          title={t('auto.components.right.sidebar.index.83a10e3c44', 'Checks')}
          summary={<ChecksSummary />}
        >
          <DetailsChecksBody worktreeId={worktree.id} />
        </DetailsSectionRow>
      )}
      <DetailsSectionRow
        section="ports"
        title={t('auto.components.right.sidebar.index.441733b630', 'Ports')}
      >
        <PortsPanel isVisible />
      </DetailsSectionRow>
      <DetailsSubagentsSection />
      {isFolderWorkspace ? (
        <>
          <DetailsSectionRow
            section="workspaces"
            title={t('auto.components.right.sidebar.index.folderWorkspaces', 'Attached worktrees')}
          >
            <FolderWorkspaceWorktreesPanel />
          </DetailsSectionRow>
          <DetailsSectionRow
            section="pr-checks"
            title={t('auto.components.right.sidebar.index.parentPrChecks', 'PR Checks')}
          >
            <FolderWorkspacePrChecksPanel isVisible />
          </DetailsSectionRow>
        </>
      ) : null}
    </>
  )
}

/** Passero's Details, docked in the right sidebar's slot. */
export function DetailsPanel(): React.JSX.Element | null {
  const worktree = useActiveWorktree()
  if (!worktree) {
    return null
  }
  return (
    <div
      data-passero-details=""
      className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pt-3.5 pb-4 scrollbar-sleek"
    >
      <DetailsEnvironment worktree={worktree} />
      <DetailsSections worktree={worktree} />
    </div>
  )
}
