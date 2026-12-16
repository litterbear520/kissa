import React, { useEffect, useMemo, useRef } from 'react'
import { History } from 'lucide-react'
import { useShallow } from '@/store/shallow'
import { useAppStore } from '@/store/index'
import { useTranslate } from '@/i18n/use-translate'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { ForkMarkedName } from '@/components/native-chat/fork/ForkMarkedName'
import type { AgentDotState } from '@/components/agent/status/AgentStateDot'
import { useAllWorktrees } from '@/store/slices/worktrees/listing/use-worktree-catalog'
import { useRepos } from '@/store/repos/use-repository-catalog'
import {
  selectFolderWorkspaces,
  selectWorktreesByRepo
} from '@/store/workspaces/catalog/workspace-record-fields'
import { useAiVaultPanelWorkspace } from '@/components/right-sidebar/ai-vault/scope/use-ai-vault-panel-workspace'
import { useAiVaultPanelHostScope } from '@/components/right-sidebar/ai-vault/scope/ai-vault-host-scope'
import { useAiVaultResumeCatalogs } from '@/components/right-sidebar/ai-vault/session-actions/use-ai-vault-resume-catalogs'
import { useAiVaultSessionRefresh } from '@/components/right-sidebar/ai-vault/scanning/ai-vault-session-refresh'
import { DEFAULT_AI_VAULT_SESSION_LIMIT } from '@/components/right-sidebar/ai-vault/session-list/ai-vault-session-limit'
import { useAiVaultPanelSessionResume } from '@/components/right-sidebar/ai-vault/session-actions/use-ai-vault-panel-session-resume'
import { useAiVaultSessionLaunchActions } from '@/components/right-sidebar/ai-vault/session-actions/ai-vault-session-launch-actions'
import { useAiVaultOriginalPaneActions } from '@/components/right-sidebar/ai-vault/session-actions/ai-vault-original-pane-actions'
import { resolveAiVaultSessionRowChatActions } from '@/components/right-sidebar/ai-vault/session-actions/ai-vault-session-chat-action'
import { useAiVaultGroupRoomRows } from '@/components/right-sidebar/ai-vault/panel/use-ai-vault-group-room-rows'
import { useAiVaultSessionDisplayTitle } from '@/components/right-sidebar/ai-vault/session-list/use-ai-vault-session-display-title'
import type { AiVaultSession } from '../../../../shared/ai-vault/contracts/ai-vault-types'
import { isAiVaultSessionEmpty } from '../../../../shared/ai-vault/session-display/ai-vault-session-filters'
import { SessionState } from '../sidebar/SessionRow'
import { openSessionsPage } from './sessions-page'
import { SidebarSectionHeader } from '@/components/sidebar/SidebarSectionHeader'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { appStoreActions } from '@/store/actions'
import { PASSERO_SECTION_KEYS } from '../sidebar/sidebar-prefs'
import './passero-sessions.css'

const RECENT_COUNT = 4
const NO_SCOPE_PATHS: readonly string[] = []

const updatedAtOf = (session: AiVaultSession): string => session.updatedAt ?? session.modifiedAt

export function RecentSessions(): React.JSX.Element {
  const t = useTranslate()
  const pageOpen = useAppStore((s) => s.activeView === 'sessions')
  const collapsed = useAppStoreKey('collapsedGroups', (groups) =>
    groups.has(PASSERO_SECTION_KEYS.recent)
  )
  const { workspaceId, worktree } = useAiVaultPanelWorkspace(undefined)
  const repos = useRepos()
  const allWorktrees = useAllWorktrees()
  const resumeTargetState = useAppStore(
    useShallow((state) => ({
      projects: state.projects,
      settings: state.settings,
      folderWorkspaces: selectFolderWorkspaces(state),
      projectGroups: state.projectGroups,
      repos: state.repos,
      worktreesByRepo: selectWorktreesByRepo(state)
    }))
  )
  const { executionHostScope } = useAiVaultPanelHostScope(workspaceId, resumeTargetState)
  useAiVaultResumeCatalogs(executionHostScope)
  const { sessions, refresh } = useAiVaultSessionRefresh(
    NO_SCOPE_PATHS,
    executionHostScope,
    DEFAULT_AI_VAULT_SESSION_LIMIT
  )
  const resume = useAiVaultPanelSessionResume({
    sessions,
    repos,
    allWorktrees,
    workspaceId,
    resumeTargetState
  })
  const launch = useAiVaultSessionLaunchActions({
    activeWorktree: worktree ?? null,
    activeWorktreeId: workspaceId,
    targetState: resumeTargetState,
    agentCmdOverrides: resumeTargetState.settings?.agentCmdOverrides
  })
  const panes = useAiVaultOriginalPaneActions()
  const roomRows = useAiVaultGroupRoomRows()
  const { getSessionWorktreeInfo } = resume
  // A session deleted on the page leaves this list when the page closes.
  const pageWasOpen = useRef(pageOpen)
  useEffect(() => {
    if (pageWasOpen.current && !pageOpen) {
      void refresh()
    }
    pageWasOpen.current = pageOpen
  }, [pageOpen, refresh])
  const recent = useMemo(
    () =>
      roomRows
        .fold(sessions)
        .filter(
          (session) =>
            !isAiVaultSessionEmpty(session) &&
            getSessionWorktreeInfo(session)?.status !== 'archived'
        )
        .toSorted((a, b) => updatedAtOf(b).localeCompare(updatedAtOf(a)))
        .slice(0, RECENT_COUNT),
    [getSessionWorktreeInfo, roomRows, sessions]
  )

  const open = (session: AiVaultSession): void => {
    if (panes.getOriginalPaneTarget(session) || panes.isStructuredSessionOpen(session)) {
      void panes.jumpToOriginalPane(session).then((opened) => {
        if (opened) {
          useAppStore.getState().setActiveView('terminal')
        }
      })
      return
    }
    const { resumeWorktreeId } = resolveAiVaultSessionRowChatActions({
      session,
      originalPaneTarget: null,
      structuredSessionOpen: false,
      resumeState: resume.getSessionResumeState(session),
      resumeInChat: resume.getSessionResumeInChat(session),
      searchHit: undefined
    })
    if (resumeWorktreeId) {
      useAppStore.getState().setActiveView('terminal')
      launch.handleResume(session, resumeWorktreeId)
    } else {
      openSessionsPage()
    }
  }

  const title = t('passero.sidebar.recent', 'Recent')
  return (
    <div className="flex shrink-0 flex-col">
      <SidebarSectionHeader
        title={title}
        sectionId="passero-recent"
        actions={null}
        fold={{
          collapsed,
          label: collapsed
            ? t('sidebar.projectsSection.expand', 'Expand {{title}}', { title })
            : t('sidebar.projectsSection.collapse', 'Collapse {{title}}', { title }),
          onToggle: () => appStoreActions.toggleCollapsedGroup(PASSERO_SECTION_KEYS.recent)
        }}
      />
      {collapsed ? null : (
        <div data-passero-recent="">
          {recent.map((session) => (
            <RecentSessionRow
              key={session.id}
              session={session}
              liveState={panes.getSessionLiveState(session)}
              onOpen={() => open(session)}
            />
          ))}
          <button
            type="button"
            data-passero-recent-row="view-all"
            aria-current={pageOpen ? 'page' : undefined}
            onClick={openSessionsPage}
          >
            <History className="size-3.5 shrink-0" strokeWidth={1.75} />
            <span className="min-w-0 flex-1 truncate">
              {t('passero.sidebar.viewAll', 'View all')}
            </span>
          </button>
        </div>
      )}
    </div>
  )
}

function RecentSessionRow({
  session,
  liveState,
  onOpen
}: {
  session: AiVaultSession
  liveState: AgentDotState | null
  onOpen: () => void
}): React.JSX.Element {
  const { title, forked } = useAiVaultSessionDisplayTitle(session)
  return (
    <button type="button" data-passero-recent-row="" title={title} onClick={onOpen}>
      <AgentIcon agent={session.agent} size={14} />
      <span className="min-w-0 flex-1 truncate">
        {forked ? <ForkMarkedName name={title} /> : title}
      </span>
      {liveState ? <SessionState state={liveState} unread={false} /> : null}
    </button>
  )
}
