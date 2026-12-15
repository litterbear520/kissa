import type React from 'react'
import { ArrowRight } from 'lucide-react'
import {
  orcaChatGroupDeleteReason,
  useOrcaChatDeleteHostReason
} from '@/lib/agent-session/chat-deletion/orca-chat-delete'
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/components/ui/context-menu'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { AgentStateDot } from '@/components/agent/status/AgentStateDot'
import { ForkMarkedName } from '@/components/native-chat/fork/ForkMarkedName'
import { useTranslate } from '@/i18n/use-translate'
import { useRepoById } from '@/store/repos/use-repository-catalog'
import type { VaultSessionRow } from '@/components/right-sidebar/ai-vault/session-list/AiVaultSessionRow'
import { SessionInlineDetails } from '@/components/right-sidebar/ai-vault/session-list/AiVaultSessionDetails'
import { SessionActionMenuItems } from '@/components/right-sidebar/ai-vault/session-list/AiVaultSessionActionMenuItems'
import { SessionRowTrailingActions } from '@/components/right-sidebar/ai-vault/session-list/SessionRowTrailingActions'
import { getSessionDetailsId } from '@/components/right-sidebar/ai-vault/session-list/ai-vault-session-row-display'
import { SessionTime } from '@/components/right-sidebar/ai-vault/session-list/ai-vault-session-time'
import { useAiVaultSessionDisplayTitle } from '@/components/right-sidebar/ai-vault/session-list/use-ai-vault-session-display-title'
import { AiVaultSearchEvidence } from '@/components/right-sidebar/ai-vault/search/AiVaultSearchEvidence'
import { aiVaultSessionDeleteBlockedReason } from '@/components/right-sidebar/ai-vault/session-actions/ai-vault-session-deletability'
import { useAiVaultSessionDeleteHost } from '@/components/right-sidebar/ai-vault/session-actions/ai-vault-session-delete-action'
import { isBotGroupMemberSession } from '../../../../shared/bots/bot-group'
import { isAntigravityReferenceSession } from '../../../../shared/agent-session/lifecycle/provider-handles/antigravity-session-origin'
import {
  latestSessionConversationTurn,
  sessionModelLabel
} from '../../../../shared/ai-vault/session-display/ai-vault-session-display'
import { aiVaultSessionMessageCountKnown } from '../../../../shared/ai-vault/session-display/cursor-acp-session-path'
import { folderLabel } from '../../../../shared/ai-vault/session-display/ai-vault-session-filters'
import { splitWorktreeIdForFilesystem } from '../../../../shared/worktree/id'
import type { AiVaultSessionWorktreeInfo } from '../../../../shared/ai-vault/session-display/ai-vault-session-worktree'
import type { AiVaultSession } from '../../../../shared/ai-vault/contracts/ai-vault-types'
import { useAppStore } from '@/store/index'
import { openAiVaultSessionLogInOrca } from '@/components/right-sidebar/ai-vault/session-actions/ai-vault-session-log-open'

type SessionRowProps = React.ComponentProps<typeof VaultSessionRow>

const leaveForWorkspace = (): void => useAppStore.getState().setActiveView('terminal')

function openLogThenShowWorkspace(session: AiVaultSession): void {
  void openAiVaultSessionLogInOrca(session).then((opened) => {
    if (opened && useAppStore.getState().activeView === 'sessions') {
      leaveForWorkspace()
    }
  })
}

function thenShowWorkspace<Args extends unknown[]>(
  action: (...args: Args) => void
): (...args: Args) => void
function thenShowWorkspace<Args extends unknown[]>(
  action: ((...args: Args) => void) | undefined
): ((...args: Args) => void) | undefined
function thenShowWorkspace<Args extends unknown[]>(
  action: ((...args: Args) => void) | undefined
): ((...args: Args) => void) | undefined {
  return action
    ? (...args: Args) => {
        leaveForWorkspace()
        action(...args)
      }
    : undefined
}

export function SessionPageRow(props: SessionRowProps): React.JSX.Element {
  const {
    session,
    liveState,
    worktreeInfo,
    vaultScope,
    detailsExpanded,
    resumeDisabled,
    resumeHidden,
    onToggleDetails,
    originalPaneTarget,
    showJumpToWorktree,
    resumeActions,
    subagentResume,
    searchHit,
    sourceHostLabel,
    onRequestDelete,
    onContinueInNewSession,
    onCopyResume,
    onCopyId,
    onCopyPath,
    onRevealLog,
    onOpenCwd,
    onRevealArtifacts
  } = props
  const t = useTranslate()
  const onResume = thenShowWorkspace(props.onResume)
  const { onJumpToOriginalPane, onJumpToWorktree } = props
  const onResumeInNewChat = thenShowWorkspace(props.onResumeInNewChat)
  const onResumeInNewCli = thenShowWorkspace(props.onResumeInNewCli)
  const onResumeInWorktree = thenShowWorkspace(props.onResumeInWorktree)
  const onResumeInNewTab = thenShowWorkspace(props.onResumeInNewTab)
  const onOpenLog = props.onOpenLog && ((): void => openLogThenShowWorkspace(session))
  const subagents = subagentResume && {
    ...subagentResume,
    onResume: thenShowWorkspace(subagentResume.onResume),
    onOpenLog: openLogThenShowWorkspace
  }
  const resumeLabel = isAntigravityReferenceSession(session)
    ? t('aiVault.continueInCli', 'Continue in CLI')
    : props.resumeLabel
  const { title, forked } = useAiVaultSessionDisplayTitle(session, originalPaneTarget)
  const detailsId = getSessionDetailsId(session.id)
  const latestTurn = latestSessionConversationTurn(session)
  const deleteHost = useAiVaultSessionDeleteHost(session)
  const chatDeleteHostReason = useOrcaChatDeleteHostReason(session.executionHostId)
  const deleteBlockedReason = session.structuredSession
    ? onRequestDelete
      ? isBotGroupMemberSession(session.structuredSession.sessionId)
        ? orcaChatGroupDeleteReason(t)
        : chatDeleteHostReason
      : t(
          'auto.components.right.sidebar.AiVaultSearchEvidence.sourceActionsUnavailable',
          'The transcript source is unavailable.'
        )
    : onRequestDelete
      ? aiVaultSessionDeleteBlockedReason(session, deleteHost, t)
      : t(
          'auto.components.right.sidebar.AiVaultSearchEvidence.sourceActionsUnavailable',
          'The transcript source is unavailable.'
        )
  const requestDelete = (): void => onRequestDelete?.(session)
  const detailsTooltip = detailsExpanded
    ? t('auto.components.right.sidebar.AiVaultSessionRow.hideDetails', 'Hide Details')
    : t('auto.components.right.sidebar.AiVaultSessionRow.showDetails', 'Show Details')
  const open = (): void => {
    if (onJumpToOriginalPane) {
      onJumpToOriginalPane()
    } else if (!resumeDisabled && !resumeHidden) {
      onResume()
    } else {
      onToggleDetails()
    }
  }
  const menuActions = {
    resumeDisabled,
    resumeHidden,
    resumeLabel,
    onJumpToOriginalPane,
    showJumpToWorktree,
    onJumpToWorktree,
    onResume,
    onContinueInNewSession,
    onResumeInNewChat,
    onResumeInNewCli,
    onCopyResume,
    onCopyId,
    onCopyPath,
    onOpenLog,
    onRevealLog,
    onOpenCwd,
    onRevealArtifacts,
    deleteBlockedReason
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild className="block w-full min-w-0">
        <div
          data-passero-session-row=""
          className="group/session-row"
          onClick={(event) => {
            const target = event.target
            if (!(target instanceof Node) || !event.currentTarget.contains(target)) {
              return
            }
            if (target instanceof Element && target.closest('[data-passero-session-row-details]')) {
              return
            }
            open()
          }}
        >
          <div data-passero-session-row-top="">
            <span data-passero-session-row-icon="">
              <AgentIcon agent={session.agent} size={18} />
            </span>
            <div data-passero-session-row-main="">
              <div data-passero-session-row-title="">
                {forked ? <ForkMarkedName name={title} /> : title}
              </div>
              {searchHit ? <AiVaultSearchEvidence hit={searchHit} /> : null}
              {!searchHit && !detailsExpanded ? (
                <div data-passero-session-row-last="">
                  {latestTurn
                    ? latestTurn.text
                    : t(
                        'auto.components.right.sidebar.AiVaultSessionRow.noPreviewAvailable',
                        'No conversation preview available'
                      )}
                </div>
              ) : null}
              <SessionPageRowMeta
                session={session}
                worktreeInfo={worktreeInfo}
                liveState={liveState}
                sourceHostLabel={sourceHostLabel}
              />
            </div>
            <div data-passero-session-row-side="">
              <SessionTime value={session.updatedAt ?? session.modifiedAt} />
              <div data-passero-session-row-actions="">
                {!resumeHidden && !resumeDisabled ? (
                  <button
                    type="button"
                    data-passero-session-row-resume=""
                    aria-label={resumeLabel}
                    onClick={(event) => {
                      event.stopPropagation()
                      onResume()
                    }}
                  >
                    {t('passero.sessions.resume', 'Resume')}
                    <ArrowRight className="size-3.5" />
                  </button>
                ) : null}
                <SessionRowTrailingActions
                  session={session}
                  detailsExpanded={detailsExpanded}
                  detailsId={detailsId}
                  detailsTooltip={detailsTooltip}
                  worktreeInfo={worktreeInfo}
                  onToggleDetails={onToggleDetails}
                  onRequestDelete={requestDelete}
                  {...menuActions}
                />
              </div>
            </div>
          </div>
          {detailsExpanded ? (
            <div data-passero-session-row-details="">
              <SessionInlineDetails
                id={detailsId}
                session={session}
                worktreeInfo={worktreeInfo}
                vaultScope={vaultScope}
                resumeActions={resumeActions}
                onResumeInWorktree={onResumeInWorktree}
                onResumeInNewTab={onResumeInNewTab}
                subagentResume={subagents}
                onContinueInNewSession={onContinueInNewSession}
                onResumeInNewChat={onResumeInNewChat}
                onResumeInNewCli={onResumeInNewCli}
                onOpenLog={onOpenLog}
              />
            </div>
          ) : null}
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <SessionActionMenuItems
          menuKind="context"
          jumpWorkspaceId={worktreeInfo?.worktreeId}
          onDelete={requestDelete}
          {...menuActions}
        />
      </ContextMenuContent>
    </ContextMenu>
  )
}

function SessionPageRowMeta({
  session,
  worktreeInfo,
  liveState,
  sourceHostLabel
}: {
  session: AiVaultSession
  worktreeInfo: AiVaultSessionWorktreeInfo | null
  liveState: SessionRowProps['liveState']
  sourceHostLabel?: string
}): React.JSX.Element {
  const t = useTranslate()
  const repoId = worktreeInfo?.worktreeId
    ? (splitWorktreeIdForFilesystem(worktreeInfo.worktreeId)?.repoId ?? null)
    : null
  const repo = useRepoById(repoId)
  const place = worktreeInfo
    ? [repo?.displayName, worktreeInfo.label].filter(Boolean).join(' / ')
    : folderLabel(session.cwd)
  const model = sessionModelLabel(session)
  const parts = [
    sourceHostLabel,
    place,
    aiVaultSessionMessageCountKnown(session)
      ? t('auto.components.right.sidebar.AiVaultSessionRow.messageCount', '{{value0}} msgs', {
          value0: session.messageCount
        })
      : null,
    session.subagentTranscriptCount === 1
      ? t('auto.components.right.sidebar.AiVaultSessionRow.subagentCountSingular', '1 subagent')
      : session.subagentTranscriptCount > 1
        ? t(
            'auto.components.right.sidebar.AiVaultSessionRow.subagentCountPlural',
            '{{value0}} subagents',
            { value0: session.subagentTranscriptCount }
          )
        : null,
    model
  ].filter(Boolean)
  return (
    <div data-passero-session-row-meta="">
      {liveState && liveState !== 'done' ? <AgentStateDot state={liveState} /> : null}
      <span className="min-w-0 truncate">{parts.join(' · ')}</span>
    </div>
  )
}
