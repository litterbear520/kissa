import React, { useContext } from 'react'
import { ArchiveRestore, FolderOpen, ListFilter, PanelsTopLeft, Rows3 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { useTranslate } from '@/i18n/use-translate'
import type { AiVaultPanelHeaderProps } from '@/components/right-sidebar/ai-vault/panel/AiVaultPanelHeader'
import { AiVaultSessionLimitMenu } from '@/components/right-sidebar/ai-vault/session-list/AiVaultSessionLimitMenu'
import {
  aiVaultBrowseSortMenu,
  aiVaultSearchSortMenu
} from '@/components/right-sidebar/ai-vault/scope/ai-vault-sort-options'
import { AI_VAULT_AGENTS } from '../../../../shared/ai-vault/contracts/ai-vault-types'
import { agentLabel } from '../../../../shared/ai-vault/session-display/ai-vault-session-filters'
import { SessionsPageStateContext } from './sessions-page'
import { usePersistedAiVaultViewOptions } from '@/components/right-sidebar/ai-vault/scope/use-persisted-ai-vault-view-options'

export function SessionsViewMenu({
  header
}: {
  header: Omit<AiVaultPanelHeaderProps, 'searchInputRef'>
}): React.JSX.Element {
  const t = useTranslate()
  const { ungrouped, setUngrouped } = useContext(SessionsPageStateContext)
  // The page's default is No grouping; the vault counts Project as its default.
  const adjustmentCount =
    header.adjustmentCount - (header.group === 'project' ? 0 : 1) + (ungrouped ? 0 : 1)
  const allAgentsSelected = header.agents.length === AI_VAULT_AGENTS.length
  const noAgentsSelected = header.agents.length === 0
  const { sort, searchSort, setSort, setSearchSort } = usePersistedAiVaultViewOptions()
  const sortMenu = header.searching ? aiVaultSearchSortMenu(t) : aiVaultBrowseSortMenu(t)
  const sortValue = header.searching ? searchSort : sort

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="relative size-6"
          aria-label={t(
            'auto.components.right.sidebar.AiVaultPanelControls.viewOptionsAriaLabel',
            'Session History view options'
          )}
        >
          <ListFilter className="size-3" />
          {adjustmentCount > 0 ? (
            <span
              aria-hidden
              className="absolute -right-1 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-medium leading-none text-primary-foreground"
            >
              {adjustmentCount}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={6} className="w-56">
        <DropdownMenuLabel>{t('passero.sessions.sortBy', 'Sort by')}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={sortValue}
          onValueChange={(next) => {
            if (header.searching) {
              const picked = aiVaultSearchSortMenu(t).options.find((o) => o.value === next)
              if (picked) {
                setSearchSort(picked.value)
              }
            } else {
              const picked = aiVaultBrowseSortMenu(t).options.find((o) => o.value === next)
              if (picked) {
                setSort(picked.value)
              }
            }
          }}
        >
          {sortMenu.options.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={option.value}>
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            {t('auto.components.right.sidebar.AiVaultPanelControls.agents', 'Agents')}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent scrollable>
            <div className="flex items-center justify-between px-2 py-1">
              <span className="text-2xs font-semibold text-muted-foreground">
                {t('auto.components.right.sidebar.AiVaultPanelControls.agents', 'Agents')}
              </span>
              <div className="flex items-center gap-1">
                <DropdownMenuItem
                  disabled={allAgentsSelected}
                  onSelect={(event) => {
                    event.preventDefault()
                    header.onAllAgentsEnabledChange(true)
                  }}
                >
                  {t(
                    'auto.components.right.sidebar.AiVaultPanelControls.selectAllAgents',
                    'Select all'
                  )}
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={noAgentsSelected}
                  onSelect={(event) => {
                    event.preventDefault()
                    header.onAllAgentsEnabledChange(false)
                  }}
                >
                  {t('auto.components.right.sidebar.AiVaultPanelControls.clearAgents', 'Clear')}
                </DropdownMenuItem>
              </div>
            </div>
            {AI_VAULT_AGENTS.map((agent) => (
              <DropdownMenuCheckboxItem
                key={agent}
                checked={header.agents.includes(agent)}
                onCheckedChange={(checked) => header.onAgentEnabledChange(agent, checked === true)}
                onSelect={(event) => event.preventDefault()}
              >
                <AgentIcon agent={agent} size={14} />
                {agentLabel(agent)}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        {header.searching ? null : (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>
              {t('auto.components.right.sidebar.AiVaultPanelControls.group', 'Group')}
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={ungrouped ? 'none' : header.group}
              onValueChange={(value) => {
                if (value === 'none') {
                  setUngrouped(true)
                  header.onGroupChange('project')
                } else if (value === 'project' || value === 'folder' || value === 'agent') {
                  setUngrouped(false)
                  header.onGroupChange(value)
                }
              }}
            >
              <DropdownMenuRadioItem value="none">
                <Rows3 className="size-3.5" />
                {t('passero.sessions.noGrouping', 'No grouping')}
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="project">
                <PanelsTopLeft className="size-3.5" />
                {t('auto.components.right.sidebar.AiVaultPanelControls.project', 'Project')}
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="folder">
                <FolderOpen className="size-3.5" />
                {t('auto.components.right.sidebar.AiVaultPanelControls.folder', 'Folder')}
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="agent">
                <ArchiveRestore className="size-3.5" />
                {t('auto.components.right.sidebar.AiVaultPanelControls.agent', 'Agent')}
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            {header.onHideEmptySessionsChange ? (
              <DropdownMenuCheckboxItem
                checked={header.hideEmptySessions}
                onCheckedChange={(checked) => header.onHideEmptySessionsChange?.(checked === true)}
                onSelect={(event) => event.preventDefault()}
              >
                {t(
                  'auto.components.right.sidebar.AiVaultPanelControls.hideEmptySessions',
                  'Hide empty sessions'
                )}
              </DropdownMenuCheckboxItem>
            ) : null}
            <AiVaultSessionLimitMenu
              sessionLimit={header.sessionLimit}
              onSessionLimitChange={header.onSessionLimitChange}
            />
          </>
        )}
        {adjustmentCount > 0 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => {
                setUngrouped(true)
                header.onReset()
              }}
            >
              {t('auto.components.right.sidebar.AiVaultPanelControls.resetView', 'Reset view')}
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
