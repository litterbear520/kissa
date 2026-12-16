import React, { useCallback, useMemo } from 'react'
import { Check } from 'lucide-react'
import {
  AgentStateDot,
  agentStateLabel,
  type AgentDotState
} from '@/components/agent/status/AgentStateDot'
import { AgentWorkingSpinner } from '@/components/agent/status/AgentWorkingSpinner'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { ForkMarkedName } from '@/components/native-chat/fork/ForkMarkedName'
import { useClaudeAgentRowView } from '@/components/dashboard/rows/use-claude-agent-row-view'
import { useAgentSendTargetRow } from '@/components/dashboard/rows/use-agent-send-target-row'
import { useAgentRowConversationNaming } from '@/components/dashboard/rows/use-agent-row-conversation-name'
import { useAgentPresentation } from '@/components/sidebar/workspace-card/activity/useWorktreeAgentRows'
import { viewClaudeAgentFromRow } from '@/lib/agent-session/navigation/claude-agent-row-view'
import { resolveRowProgramStatus } from '@/lib/program-status/agent-row-presentation'
import { useAgentRowMenuTrigger } from '@/components/sidebar/workspace-actions/context-menu/agent-row-menu-target'
import CacheTimer, {
  usePromptCacheCountdownForPane
} from '@/components/sidebar/workspace-card/activity/CacheTimer'
import {
  getCompactAgentSecondary,
  type CompactAgentRow
} from '@/components/sidebar/workspace-card/activity/worktree-card-compact-agent-row'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { formatAgentTypeLabel } from '../../../../shared/agent-status/presentation/agent-type-label'
import { agentRowDisplayDotState } from '../../../../shared/agent-row-dot-state'
import { getAgentRowPrimaryText } from '../../../../shared/agent-status/presentation/agent-row-primary-text'
import { ItemStatusIcon, ProjectGlyph } from '@/passero/projects/glyphs'
import { useLinkedWorkItem } from './linked-work-item'
import './passero-sidebar.css'

type Props = React.ComponentProps<typeof CompactAgentRow>

export const SessionRow = React.memo(function SessionRow({
  agent,
  showModel = true,
  now,
  parentConversationDescription,
  onActivate,
  sendTargetStatus,
  sendTargetDisabledReason,
  onSendTargetClick,
  isFocusedPane = false,
  cacheTimerActive = true,
  isUnvisited = false
}: Props): React.JSX.Element {
  const t = useTranslate()
  const view = useClaudeAgentRowView(agent)
  const highlighted = view ? view.current && view.focused : isFocusedPane
  const { presentation, dotStateOverride } = resolveRowProgramStatus(agent)
  const state = dotStateOverride ?? agentRowDisplayDotState(agent)
  const { name: conversationName, forked } = useAgentRowConversationNaming(agent)
  const title =
    conversationName ?? (getAgentRowPrimaryText(agent.entry) || agentStateLabel(state, t))
  const secondary = getCompactAgentSecondary(agent, now, undefined, presentation, t)
  const model = showModel ? (agent.entry.model?.trim() ?? '') : ''
  const cacheTimer = usePromptCacheCountdownForPane(agent.paneKey, cacheTimerActive)
  const linked = useLinkedWorkItem(agent.tab.id, agent.paneKey)

  const handleActivate = useCallback(
    (event?: React.MouseEvent) => {
      event?.stopPropagation()
      onActivate(agent.tab.id, agent.activationPaneKey ?? agent.paneKey)
      void viewClaudeAgentFromRow(agent)
    },
    [agent, onActivate]
  )
  const menuTrigger = useAgentRowMenuTrigger(agent, handleActivate, sendTargetStatus)
  const sendTargetRow = useAgentSendTargetRow(agent.paneKey, sendTargetStatus, onSendTargetClick)

  return (
    <div
      draggable={false}
      className={cn(
        'compact-agent-row agent-disclosure-row group/compact-agent-row worktree-agent-row-hover flex h-7 min-w-0 cursor-pointer items-center gap-2 rounded-md px-1.5 text-[12.5px] leading-none text-foreground',
        highlighted && 'bg-worktree-sidebar-accent',
        sendTargetStatus === 'sending' && 'cursor-progress opacity-75',
        sendTargetStatus === 'disabled' && 'cursor-default opacity-60'
      )}
      onClickCapture={sendTargetRow.onClickCapture}
      onClick={handleActivate}
      onMouseDown={(event) => {
        event.stopPropagation()
        sendTargetRow.onMouseDown(event)
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onDragStart={(event) => event.stopPropagation()}
      data-workspace-agent-row=""
      {...menuTrigger}
      data-focused-agent-pane={highlighted ? 'true' : undefined}
      data-current={view?.current ? 'true' : undefined}
      aria-current={view?.current ? 'true' : undefined}
      aria-description={parentConversationDescription}
      data-agent-send-target={sendTargetStatus}
      role={agent.lineage ? 'treeitem' : undefined}
      aria-level={agent.lineage ? agent.lineage.depth + 1 : undefined}
      title={
        sendTargetDisabledReason ??
        [title, secondary, agentStateLabel(state, t)].filter(Boolean).join(' · ')
      }
    >
      <span className="inline-flex shrink-0" aria-label={formatAgentTypeLabel(agent.agentType)}>
        <AgentTypeIcon agentType={agent.agentType} size={15} />
      </span>
      <span
        className={cn(
          'min-w-0 flex-1 truncate leading-4',
          isUnvisited ? 'font-semibold' : 'font-normal'
        )}
      >
        {forked && conversationName !== null ? <ForkMarkedName name={title} /> : title}
      </span>
      {model ? (
        <span className="min-w-0 max-w-24 shrink truncate font-mono text-3xs text-muted-foreground">
          {model}
        </span>
      ) : null}
      {cacheTimer ? <CacheTimer startedAt={cacheTimer.startedAt} ttlMs={cacheTimer.ttlMs} /> : null}
      {linked?.project ? (
        <span className="inline-flex shrink-0" title={linked.project.name}>
          <ProjectGlyph glyph={linked.project.glyph} />
        </span>
      ) : null}
      {linked ? (
        <ItemStatusIcon status={linked.status} />
      ) : (
        <SessionState state={state} progress={presentation.progress} unread={isUnvisited} />
      )}
    </div>
  )
})

export function SessionState({
  state,
  progress,
  unread
}: {
  state: AgentDotState
  progress?: number
  unread: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const stateLabel = agentStateLabel(state, t)
  const label =
    unread && state === 'done'
      ? t('workspace.activity.unreadLabel', '{{status}} · Unread', { status: stateLabel })
      : stateLabel
  if (state === 'idle') {
    return null
  }
  if (state === 'working' && progress === undefined) {
    return (
      <span
        className="inline-flex size-3.5 shrink-0 items-center justify-center"
        aria-label={label}
      >
        <AgentWorkingSpinner size={12} />
      </span>
    )
  }
  if (
    (state === 'waiting' || state === 'permission' || state === 'blocked') &&
    progress === undefined
  ) {
    return (
      <span
        className="inline-flex size-3.5 shrink-0 items-center justify-center"
        aria-label={label}
      >
        <span data-passero-session-waiting="" className="block size-[9px] rounded-full" />
      </span>
    )
  }
  if (state === 'done') {
    return (
      <span
        className="inline-flex size-3.5 shrink-0 items-center justify-center"
        data-passero-session-done=""
        aria-label={label}
      >
        <Check className="size-[13px]" strokeWidth={2.3} aria-hidden="true" />
      </span>
    )
  }
  return (
    <span className="inline-flex size-3.5 shrink-0 items-center justify-center">
      <AgentStateDot state={state} size="md" progress={progress} unread={unread} />
    </span>
  )
}

/** Children listed under a session: its workers' own chats and terminals, not its sub-agents (all of them while picking a send target). */
export function useSessionChildKeys(
  paneKey: string,
  childKeys: readonly string[],
  includeSubagents: boolean
): readonly string[] {
  const joined = useAgentPresentation(
    `children\0${paneKey}`,
    useCallback(
      (projection) =>
        childKeys
          .filter((key) => includeSubagents || projection.row(key)?.rowSource !== 'subagent')
          .join('\n'),
      [childKeys, includeSubagents]
    )
  )
  return useMemo(() => (joined ? joined.split('\n') : []), [joined])
}
