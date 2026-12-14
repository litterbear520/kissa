import React, { useContext, useMemo } from 'react'
import { LoaderCircle, RefreshCw, Search, X } from 'lucide-react'
import { ImeInput } from '@/lib/text-input/ime/ime-text-field'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { useTranslate } from '@/i18n/use-translate'
import {
  VaultHostScopeMenu,
  VaultViewMenu
} from '@/components/right-sidebar/ai-vault/panel/AiVaultPanelControls'
import type { AiVaultPanelHeaderProps } from '@/components/right-sidebar/ai-vault/panel/AiVaultPanelHeader'
import {
  AI_VAULT_AGENTS,
  type AiVaultAgent,
  type AiVaultScope,
  type AiVaultSession
} from '../../../../shared/ai-vault/contracts/ai-vault-types'
import { SessionsWorkspaceStatusContext } from './sessions-page'
import { agentLabel } from '../../../../shared/ai-vault/session-display/ai-vault-session-filters'

const SCOPES: readonly AiVaultScope[] = ['workspace', 'project', 'all']
const NO_SESSIONS: readonly AiVaultSession[] = []

export function SessionsPageHeader(header: AiVaultPanelHeaderProps): React.JSX.Element {
  const { status, setStatus } = useContext(SessionsWorkspaceStatusContext)
  const sessions = header.sessions ?? NO_SESSIONS
  const t = useTranslate()
  const scopeLabels: Record<AiVaultScope, string> = {
    workspace: t('auto.components.right.sidebar.AiVaultPanelControls.workspaceScope', 'Workspace'),
    project: t('auto.components.right.sidebar.AiVaultPanelControls.projectScope', 'Project'),
    all: t('auto.components.right.sidebar.AiVaultPanelControls.allScope', 'All')
  }
  const scopeAvailable: Record<AiVaultScope, boolean> = {
    workspace: Boolean(header.activeWorktreePath),
    project: Boolean(header.activeProjectKey),
    all: true
  }
  const allAgents = header.agents.length === AI_VAULT_AGENTS.length
  const onlyAgent = header.agents.length === 1 ? header.agents[0] : null
  const agentButtons = useMemo(() => {
    const present = new Set<AiVaultAgent>(sessions.map((session) => session.agent))
    if (onlyAgent) {
      present.add(onlyAgent)
    }
    return AI_VAULT_AGENTS.filter((agent) => present.has(agent))
  }, [onlyAgent, sessions])
  const showOnlyAgent = (agent: AiVaultAgent): void => {
    header.onAllAgentsEnabledChange(false)
    header.onAgentEnabledChange(agent, true)
  }

  return (
    <div className="passero-sessions-header">
      <div className="flex min-w-0 flex-wrap items-center gap-3.5">
        <ToggleGroup
          type="single"
          variant="segmented-pill"
          value={header.scope}
          onValueChange={(value) => {
            if (value === 'workspace' || value === 'project' || value === 'all') {
              header.onScopeChange(value)
            }
          }}
        >
          {SCOPES.map((scope) => (
            <ToggleGroupItem
              key={scope}
              value={scope}
              disabled={!scopeAvailable[scope]}
              className="h-[26px] px-3 text-[12.5px]"
            >
              {scopeLabels[scope]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <ToggleGroup
          type="single"
          variant="underline"
          value={status}
          onValueChange={(value) => {
            if (value === 'archived' || value === 'active') {
              setStatus(value)
            }
          }}
          className="h-[26px] gap-3.5"
        >
          <ToggleGroupItem value="active" className="text-[12.5px]">
            {t('passero.sessions.active', 'Active')}
          </ToggleGroupItem>
          <ToggleGroupItem value="archived" className="text-[12.5px]">
            {t('passero.sessions.archived', 'Archived')}
          </ToggleGroupItem>
        </ToggleGroup>
        <span className="flex-1" />
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            className="passero-sessions-agent"
            aria-pressed={allAgents}
            onClick={() => header.onAllAgentsEnabledChange(true)}
            title={t('passero.sessions.allAgents', 'All agents')}
          >
            {t('auto.components.right.sidebar.AiVaultPanelControls.allScope', 'All')}
          </button>
          {agentButtons.map((agent) => (
            <button
              key={agent}
              type="button"
              className="passero-sessions-agent"
              aria-pressed={onlyAgent === agent}
              onClick={() => showOnlyAgent(agent)}
              title={agentLabel(agent)}
              aria-label={agentLabel(agent)}
            >
              <AgentIcon agent={agent} size={14} />
            </button>
          ))}
        </div>
        <div className="flex items-center gap-0.5">
          <VaultHostScopeMenu
            executionHostScope={header.executionHostScope}
            hostOptions={header.hostScopeOptions}
            onExecutionHostScopeChange={header.onExecutionHostScopeChange}
          />
          <VaultViewMenu
            searching={header.searching}
            agents={header.agents}
            group={header.group}
            hideEmptySessions={header.hideEmptySessions}
            sessionLimit={header.sessionLimit}
            adjustmentCount={header.adjustmentCount}
            onAgentEnabledChange={header.onAgentEnabledChange}
            onAllAgentsEnabledChange={header.onAllAgentsEnabledChange}
            onGroupChange={header.onGroupChange}
            onHideEmptySessionsChange={header.onHideEmptySessionsChange}
            onSessionLimitChange={header.onSessionLimitChange}
            onReset={header.onReset}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="size-6"
            title={t(
              'auto.components.right.sidebar.AiVaultPanel.refreshSessionHistory',
              'Refresh Session History'
            )}
            aria-label={t(
              'auto.components.right.sidebar.AiVaultPanel.refreshSessionHistory',
              'Refresh Session History'
            )}
            onClick={header.onRefresh}
            disabled={header.searching && header.loading}
            aria-busy={header.loading}
          >
            {header.loading ? (
              <LoaderCircle className="size-3 animate-spin" />
            ) : (
              <RefreshCw className="size-3" />
            )}
          </Button>
        </div>
      </div>
      <label className="passero-sessions-search">
        <Search className="size-[15px] shrink-0 text-muted-foreground" />
        <ImeInput
          ref={header.searchInputRef}
          value={header.query}
          onChange={(event) => header.onQueryChange(event.target.value)}
          placeholder={t(
            'auto.components.right.sidebar.AiVaultPanel.searchSessions',
            'Search sessions'
          )}
          aria-label={t(
            'auto.components.right.sidebar.AiVaultPanel.searchSessions',
            'Search sessions'
          )}
          className="min-w-0 flex-1 bg-transparent text-[13px] text-foreground outline-none placeholder:text-muted-foreground"
          onKeyDown={(event) => {
            header.onSearchKeyDown?.(event)
            if (event.key === 'Escape' && !event.defaultPrevented) {
              event.stopPropagation()
              header.onQueryChange('')
            }
          }}
          spellCheck={false}
        />
        {header.searching && header.loading ? (
          <LoaderCircle className="size-3 animate-spin text-muted-foreground" />
        ) : null}
        {header.query ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="size-5 rounded-sm text-muted-foreground hover:text-foreground"
            onClick={() => header.onQueryChange('')}
            aria-label={t('auto.components.right.sidebar.AiVaultPanel.clearSearch', 'Clear search')}
          >
            <X className="size-3" />
          </Button>
        ) : null}
      </label>
    </div>
  )
}
