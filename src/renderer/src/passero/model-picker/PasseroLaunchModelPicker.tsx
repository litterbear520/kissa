import { useCallback, useMemo, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { AgentVariantIcon } from '@/components/agent/icons/AgentVariantIcon'
import { AgentInstallOffers } from '@/components/agent/AgentInstallOffers'
import { AgentLaunchPickerDropdown } from '@/components/agent/AgentLaunchPickerDropdown'
import type { AgentLaunchPicker } from '@/components/agent/AgentLaunchPicker'
import { useAgentPickerDraftScope } from '@/components/agent/agent-launch-picker-drafts'
import { useAgentLaunchPickerInventory } from '@/components/agent/use-agent-launch-picker-inventory'
import {
  agentLaunchSetupState,
  rememberPickedAgentModel
} from '@/components/agent/agent-launch-setup-state'
import { useTranslate } from '@/i18n/use-translate'
import { getAgentLabel } from '@/lib/agent-catalog/agent-catalog'
import { isAgentMenuZeroReady } from '../../../../shared/agent-launch/picker/agent-launch-picker-listing'
import { isFastServiceTier } from '../../../../shared/agent-session/options/model-catalog/structured-agent-session-discovered-model'
import { nativeChatSessionChoiceShortLabel } from '../../../../shared/native-chat/input/session-options/native-chat-session-option-labels'
import {
  agentPickerDraft,
  type AgentPickerEntry
} from '../../../../shared/agent-launch/picker/agent-launch-picker'
import { sayPasseroOption } from './passero-effort-levels'
import { PasseroEnergyBorder } from './PasseroEnergyBorder'

type LaunchPickerProps = React.ComponentProps<typeof AgentLaunchPicker>
type Agent = AgentPickerEntry['agent']

export function PasseroLaunchModelPicker({
  model,
  entries: suppliedEntries,
  agent,
  value,
  worktreeId,
  disabled,
  onPick
}: Pick<
  LaunchPickerProps,
  'model' | 'entries' | 'agent' | 'value' | 'worktreeId' | 'disabled' | 'onPick'
>): React.JSX.Element {
  const t = useTranslate()
  const draftScope = useAgentPickerDraftScope()
  const [open, setOpen] = useState(false)
  const [browsed, setBrowsed] = useState<Agent>()
  const search = useRef<HTMLInputElement | null>(null)
  const observed = useAgentLaunchPickerInventory(
    worktreeId,
    model,
    open && !suppliedEntries,
    browsed ?? agent ?? undefined
  )
  const entries = suppliedEntries ?? observed
  const entry = entries.find((candidate) => candidate.agent === agent)
  const draft = entry
    ? ((value?.agent === entry.agent ? value : undefined) ?? agentPickerDraft(entry))
    : undefined
  const draftContentKey = entry && draft ? JSON.stringify(draft) : null
  const pill = useMemo(() => {
    if (!entry || !draftContentKey) {
      return null
    }
    const state = agentLaunchSetupState(entry, JSON.parse(draftContentKey))
    const level = state.optionRows.find(
      (row) => row.category === 'thought_level' && row.kind.type === 'select'
    )
    const choice =
      level?.kind.type === 'select'
        ? level.kind.choices.find((candidate) => candidate.value === level.kind.currentValue)
        : undefined
    const speed = state.optionRows.find(
      (row) => row.id === 'fastMode' || row.id === 'serviceTier'
    )?.kind
    const fast =
      speed?.type === 'boolean'
        ? speed.currentValue
        : speed?.type === 'select' &&
          speed.choices.some(
            (candidate) => candidate.value === speed.currentValue && isFastServiceTier(candidate)
          )
    return {
      model:
        state.models.find((candidate) => candidate.id === state.currentModel)?.label ??
        state.currentModel ??
        entry.label,
      level: choice?.value,
      levelLabel: [
        choice ? nativeChatSessionChoiceShortLabel(choice, sayPasseroOption, 'effort') : '',
        fast ? sayPasseroOption('fast') : ''
      ]
        .filter(Boolean)
        .join(' ')
    }
  }, [entry, draftContentKey])
  const pick = useCallback<LaunchPickerProps['onPick']>(
    (picked, next, from, surface, permissionPicked) => {
      if (next && from) {
        rememberPickedAgentModel(from, next)
      }
      onPick(picked, next, from, surface, permissionPicked)
    },
    [onPick]
  )
  const settled = model.state === 'settled'
  const zeroReady = settled && isAgentMenuZeroReady(model)
  const selectLabel = t('agentPicker.select', 'Select agent')
  return (
    <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          disabled={disabled}
          aria-label={[selectLabel, [pill?.model, pill?.levelLabel].filter(Boolean).join(' ')]
            .filter(Boolean)
            .join(', ')}
          className="max-w-72"
        >
          {agent ? <AgentVariantIcon agent={agent} size={14} /> : null}
          <span className="truncate">
            {pill?.model ?? (agent ? getAgentLabel(agent) : selectLabel)}
          </span>
          {pill?.levelLabel ? (
            <span data-passero-effort={pill.level} className="shrink-0">
              {pill.levelLabel}
            </span>
          ) : null}
          <ChevronDown className="size-3 shrink-0" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        side="top"
        sideOffset={4}
        collisionPadding={8}
        variant={settled && !zeroReady ? 'picker' : 'default'}
        data-passero-model-picker={settled && !zeroReady ? '' : undefined}
        className={
          settled && !zeroReady
            ? 'flex w-[min(20rem,var(--radix-dropdown-menu-content-available-width))] flex-col overflow-hidden'
            : 'min-w-64'
        }
        onOpenAutoFocus={(event) => {
          if (search.current) {
            event.preventDefault()
            search.current.focus({ preventScroll: true })
          }
        }}
      >
        {zeroReady ? (
          <AgentInstallOffers
            model={model}
            entries={entries}
            disabled={disabled}
            hideAgentSettings
          />
        ) : settled ? (
          <AgentLaunchPickerDropdown
            entries={entries}
            agent={agent}
            value={value}
            draftScope={draftScope}
            disabled={disabled}
            selectAgentOnTab
            browseOnTab
            variant="switcher"
            searchInputRef={(input) => {
              search.current = input
            }}
            onPaneChange={setBrowsed}
            onPick={pick}
            onClose={() => setOpen(false)}
          />
        ) : (
          <DropdownMenuItem disabled>{selectLabel}</DropdownMenuItem>
        )}
        {settled && !zeroReady ? <PasseroEnergyBorder /> : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
