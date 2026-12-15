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
  rememberPickedAgentModel,
  usePickedAgentModel
} from '@/components/agent/agent-launch-setup-state'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import { useTranslate } from '@/i18n/use-translate'
import { getAgentLabel } from '@/lib/agent-catalog/agent-catalog'
import { isAgentMenuZeroReady } from '../../../../shared/agent-launch/picker/agent-launch-picker-listing'
import { isFastServiceTier } from '../../../../shared/agent-session/options/model-catalog/structured-agent-session-discovered-model'
import { nativeChatSessionChoiceShortLabel } from '../../../../shared/native-chat/input/session-options/native-chat-session-option-labels'
import {
  agentPickerDraft,
  type AgentPickerDraft,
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
  cli,
  onPick
}: Pick<
  LaunchPickerProps,
  'model' | 'entries' | 'agent' | 'value' | 'worktreeId' | 'disabled' | 'cli' | 'onPick'
>): React.JSX.Element {
  const t = useTranslate()
  const languageRevision = useUiLanguageRevision()
  // The page's Chat or CLI mode decides which models and levels show; the picker never changes it.
  const surface: AgentPickerDraft['surface'] = cli ? 'terminal' : 'chat'
  const [initialQuery, setInitialQuery] = useState('')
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
  // The page launches its pick in the page's mode, so the pill shows it in that mode too.
  const surfaceValue =
    value?.agent === agent ? (value.surface === surface ? value : { ...value, surface }) : undefined
  // Each agent's last pick, so going back to its tab brings back its model and level.
  const picksByAgent = useRef(new Map<Agent, AgentPickerDraft>())
  const draftForEntry = useCallback(
    (candidate: AgentPickerEntry) => agentPickerDraft(candidate, surface),
    [surface]
  )
  const draft = entry ? (surfaceValue ?? draftForEntry(entry)) : undefined
  const pickedModel = usePickedAgentModel(
    entry?.agent,
    entry?.rows[0]?.executionHostId,
    draft?.choices.model
  )
  const draftContentKey = entry && draft ? JSON.stringify([languageRevision, draft]) : null
  const pill = useMemo(() => {
    if (!entry || !draftContentKey) {
      return null
    }
    const [, parsed]: [unknown, AgentPickerDraft] = JSON.parse(draftContentKey)
    const listed =
      entry.catalog.origin !== 'unknown' &&
      entry.catalog.models.some((candidate) => candidate.id === parsed.choices.model)
    // A model picked from a listing that has since closed keeps its name from the picked-model cache.
    const shown: AgentPickerEntry =
      pickedModel && !listed
        ? {
            ...entry,
            catalog: {
              origin: 'probe',
              fetchedAt: 0,
              models: [
                ...(entry.catalog.origin === 'unknown' ? [] : entry.catalog.models),
                pickedModel
              ]
            }
          }
        : entry
    const state = agentLaunchSetupState(shown, parsed)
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
  }, [entry, draftContentKey, pickedModel])
  const pick = useCallback<LaunchPickerProps['onPick']>(
    (picked, next, from, _pickedSurface, permissionPicked) => {
      if (next && from) {
        rememberPickedAgentModel(from, next)
      }
      const draft = next ? { ...next, surface } : picksByAgent.current.get(picked)
      if (draft) {
        picksByAgent.current.set(picked, draft)
      }
      onPick(picked, draft, from, undefined, permissionPicked)
    },
    [onPick, surface]
  )
  const settled = model.state === 'settled'
  const zeroReady = settled && isAgentMenuZeroReady(model)
  const selectLabel = t('agentPicker.select', 'Select agent')
  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) {
          setInitialQuery('')
        }
      }}
      modal={false}
    >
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
          // Typing on the closed pill opens it with that key already in the search.
          onKeyDown={(event) => {
            if (
              event.key.length === 1 &&
              event.key !== ' ' &&
              !event.metaKey &&
              !event.ctrlKey &&
              !event.altKey
            ) {
              event.preventDefault()
              setInitialQuery(event.key)
              setOpen(true)
            }
          }}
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
        side="bottom"
        sideOffset={4}
        collisionPadding={8}
        // Stays under the pill as in the prototype; a short window shortens the list instead of flipping.
        avoidCollisions={!(settled && !zeroReady)}
        variant={settled && !zeroReady ? 'picker' : 'default'}
        data-passero-model-picker={settled && !zeroReady ? '' : undefined}
        className={
          settled && !zeroReady
            ? 'flex max-h-(--radix-dropdown-menu-content-available-height) w-[min(20rem,var(--radix-dropdown-menu-content-available-width))] flex-col overflow-hidden'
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
            value={surfaceValue}
            draftForEntry={draftForEntry}
            draftScope={draftScope}
            disabled={disabled}
            selectAgentOnTab
            variant="switcher"
            initialQuery={initialQuery}
            searchInputRef={(input) => {
              search.current = input
            }}
            onPaneChange={setBrowsed}
            onPick={pick}
            onClose={() => {
              setOpen(false)
              setInitialQuery('')
            }}
          />
        ) : (
          <DropdownMenuItem disabled>{selectLabel}</DropdownMenuItem>
        )}
        {settled && !zeroReady ? <PasseroEnergyBorder /> : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
