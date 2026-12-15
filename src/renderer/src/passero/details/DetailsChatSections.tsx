import React, { useMemo } from 'react'
import { AgentStateDot } from '@/components/agent/status/AgentStateDot'
import { agentChildRowName } from '@/components/agent/status/agent-child-row-text'
import { NativeChatMcpTray } from '@/components/native-chat/mcp/NativeChatMcpTray'
import { useTranslate } from '@/i18n/use-translate'
import { structuredAgentLabel } from '@/lib/agent-session/launch/structured-agent-session-launch-label'
import { selectFocusedChatTab } from '@/lib/focused-chat-workers'
import { useHostStructuredAgent } from '@/runtime/native-chat/agent-catalogs/use-host-structured-agent'
import { useStructuredAgentSessionHostCapabilityState } from '@/runtime/native-chat/host-capabilities/structured-agent-session-host-capability'
import {
  structuredAgentSessionOwnerForTab,
  structuredAgentSessionTargetForHost
} from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { useAppStore } from '@/store'
import { useStructuredAgentSessionActiveAgent } from '@/components/native-chat/session/status/structured-agent-session-status-hooks'
import { AGENT_SESSION_MCP_RUNTIME_CAPABILITY } from '../../../../shared/agent-session/capabilities/agent-session-runtime-capabilities'
import { chatPaneKey } from '../../../../shared/agent-session/view/chat-pane-address'
import {
  agentChildRowContextForParent,
  buildAgentChildRowModels,
  buildLegacyAgentChildRowModels,
  flattenAgentChildRowModels,
  type AgentChildRowModel
} from '../../../../shared/agent-status/presentation/agent-child-row-model'
import type {
  AgentStatusEntry,
  AgentType
} from '../../../../shared/agent-status/contracts/agent-status-types'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { DetailsRow, DetailsSectionRow, DetailsTrayFrame, ShowMoreList } from './details-rows'
import { toggleDetailsSection, useDetailsStore } from './details-state'

const LOCAL: RuntimeClientTarget = { kind: 'local' }

type FocusedChat = { sessionId: string; agent: AgentType; target: RuntimeClientTarget }

function useFocusedChat(): FocusedChat | null {
  const tab = useAppStore((s) => selectFocusedChatTab(s, s.activeWorktreeId))
  const owner = useAppStore((s) => (tab ? structuredAgentSessionOwnerForTab(s, tab) : null))
  const target = useMemo(() => structuredAgentSessionTargetForHost(owner) ?? LOCAL, [owner])
  const sessionId = tab?.entityId
  // A chat that switched agents runs the new one; the tab keeps the agent it opened with.
  const liveAgent = useStructuredAgentSessionActiveAgent(sessionId ?? '', target)
  const agent = liveAgent ?? tab?.agentSessionAgent
  return useMemo(
    () => (sessionId && agent ? { sessionId, agent, target } : null),
    [sessionId, agent, target]
  )
}

/** The same test the composer uses before it offers `/mcp`. */
function useChatManagesMcp(chat: FocusedChat | null): boolean {
  const target = chat?.target ?? LOCAL
  const hostAgent = useHostStructuredAgent(target, chat?.agent ?? '')
  const remoteManagesMcp =
    useStructuredAgentSessionHostCapabilityState(
      chat && target.kind !== 'local' ? target : null,
      AGENT_SESSION_MCP_RUNTIME_CAPABILITY
    ) === 'supported'
  return (
    chat !== null &&
    hostAgent?.capabilities.mcpServers === true &&
    (target.kind === 'local' || remoteManagesMcp)
  )
}

export function DetailsConnectorsSection(): React.JSX.Element | null {
  const t = useTranslate()
  const chat = useFocusedChat()
  const managesMcp = useChatManagesMcp(chat)
  const opens = useDetailsStore((state) => state.connectorsOpens)
  if (!chat || !managesMcp) {
    return null
  }
  return (
    <DetailsSectionRow section="connectors" title={t('passero.details.connectors', 'Connectors')}>
      <DetailsTrayFrame>
        <NativeChatMcpTray
          key={`${chat.sessionId}:${chat.agent}`}
          sessionId={chat.sessionId}
          target={chat.target}
          agent={chat.agent}
          agentLabel={structuredAgentLabel(chat.agent)}
          opens={opens}
          onClose={() => toggleDetailsSection('connectors')}
        />
      </DetailsTrayFrame>
    </DetailsSectionRow>
  )
}

const NO_SUBAGENTS: readonly AgentChildRowModel[] = []

function subagentRows(entry: AgentStatusEntry | undefined): readonly AgentChildRowModel[] {
  if (!entry || (entry.children === undefined && !entry.subagents?.length)) {
    return NO_SUBAGENTS
  }
  const context = agentChildRowContextForParent(entry, true)
  const rows =
    entry.children !== undefined
      ? buildAgentChildRowModels(entry.children, context)
      : buildLegacyAgentChildRowModels(entry.subagents ?? [], context)
  return flattenAgentChildRowModels(rows).filter((row) => row.kind === 'agent')
}

export function DetailsSubagentsSection(): React.JSX.Element | null {
  const t = useTranslate()
  const chat = useFocusedChat()
  const sessionId = chat?.sessionId ?? null
  const entry = useAppStore((s) =>
    sessionId ? s.agentStatusByPaneKey.get(chatPaneKey(sessionId)) : undefined
  )
  const rows = useMemo(() => subagentRows(entry), [entry])
  if (rows.length === 0) {
    return null
  }
  const running = rows.filter((row) => row.displayState === 'working').length
  return (
    <DetailsSectionRow
      section="subagents"
      title={t('passero.details.subagents', 'Subagents')}
      summary={<span className="text-xs tabular-nums text-muted-foreground">{running}</span>}
    >
      <ShowMoreList
        rows={rows.map((row) => (
          <DetailsRow key={row.id} icon={<AgentStateDot state={row.displayState} size="sm" />}>
            <span className="min-w-0 flex-1 truncate">{agentChildRowName(row)}</span>
          </DetailsRow>
        ))}
      />
    </DetailsSectionRow>
  )
}
