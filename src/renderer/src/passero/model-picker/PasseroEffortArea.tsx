import { useState } from 'react'
import { Infinity as InfinityIcon, Workflow, Zap } from 'lucide-react'
import { Toggle } from '@/components/ui/toggle'
import { NativeChatEffortSlider } from '@/components/native-chat/session/options/controls/NativeChatEffortSlider'
import { NativeChatSessionOptionRows } from '@/components/native-chat/session/options/controls/NativeChatSessionOptionRows'
import { NativeChatSessionSpeedButton } from '@/components/native-chat/session/options/controls/NativeChatSessionSpeedButton'
import { translate } from '@/i18n/i18n'
import {
  isReadOnlySessionOptionValue,
  type SessionOptionDescriptor,
  type SessionOptionValue
} from '../../../../shared/native-chat/input/native-chat-session-options'
import {
  nativeChatSessionChoiceLabel,
  nativeChatSessionOptionDisabledReason,
  nativeChatSessionOptionLabel
} from '../../../../shared/native-chat/input/session-options/native-chat-session-option-labels'
import { speedButtonTiers } from '../../../../shared/native-chat/input/session-options/native-chat-session-speed-tiers'
import { TEXT_ACTION_DEFAULT_MODEL } from '../../../../shared/agent-launch/picker/agent-launch-picker-text-action'
import type { AgentPickerEntry } from '../../../../shared/agent-launch/picker/agent-launch-picker'
import {
  agentEffortMode,
  levelUnderMode,
  passeroEffortLevels,
  PERSISTENT_EFFORT,
  sayPasseroOption as say,
  type PasseroEffortMode
} from './passero-effort-levels'
import './model-picker.css'

type OnSet = (option: SessionOptionDescriptor, value: SessionOptionValue) => void

const NO_PENDING: ReadonlySet<string> = new Set()

const isEffortLevels = (descriptor: SessionOptionDescriptor): boolean =>
  descriptor.category === 'thought_level' && descriptor.kind.type === 'select' && !descriptor.action

const isSpeed = (descriptor: SessionOptionDescriptor): boolean =>
  !descriptor.action &&
  ((descriptor.kind.type === 'boolean' && descriptor.id === 'fastMode') ||
    speedButtonTiers(descriptor) !== null)

/**
 * The picker's effort section: the level's name over a quiet track, the mode switch (Ultracode or
 * Persistent) beside it. `data-passero-level` drives the popover's energy border and colors.
 */
export function PasseroEffortArea({
  entry,
  options,
  onSet
}: {
  entry: AgentPickerEntry
  options: readonly SessionOptionDescriptor[]
  onSet: OnSet
}): React.JSX.Element {
  const effort = options.find(isEffortLevels)
  const speed = options.filter(isSpeed)
  const rest = options.filter((option) => !isEffortLevels(option) && !isSpeed(option))
  return (
    <div className="flex shrink-0 flex-col border-t border-border px-3.5 pt-2.5 pb-3.5">
      {effort ? (
        <EffortLevels
          descriptor={effort}
          agentMode={agentEffortMode(entry)}
          speed={speed}
          onSet={onSet}
        />
      ) : (
        <EffortLevels descriptor={null} agentMode={null} speed={speed} onSet={onSet} />
      )}
      {rest.length ? (
        <div className="mt-2 -mx-2">
          <NativeChatSessionOptionRows
            options={rest}
            shownReason={null}
            pendingIds={NO_PENDING}
            divided={false}
            layout="menu"
            onSet={onSet}
            onAction={() => {}}
          />
        </div>
      ) : null}
    </div>
  )
}

function EffortLevels({
  descriptor,
  agentMode,
  speed,
  onSet
}: {
  descriptor: SessionOptionDescriptor | null
  agentMode: PasseroEffortMode | null
  speed: readonly SessionOptionDescriptor[]
  onSet: OnSet
}): React.JSX.Element {
  const choices = descriptor?.kind.type === 'select' ? descriptor.kind.choices : []
  const current = descriptor?.kind.type === 'select' ? descriptor.kind.currentValue : undefined
  const { stops, mode } = passeroEffortLevels(choices)
  const modeOn = mode !== undefined && current === mode.value
  // The level a mode hands back when switched off.
  const [remembered, setRemembered] = useState(current)
  if (current !== undefined && !modeOn && current !== remembered) {
    setRemembered(current)
  }
  const off = !descriptor || !descriptor.settable || isReadOnlySessionOptionValue(descriptor)
  const underMode = mode && modeOn ? levelUnderMode(stops, remembered, mode.value) : undefined
  const level = modeOn
    ? mode.value === PERSISTENT_EFFORT
      ? stops.at(-1)?.value
      : underMode
    : (current ?? stops.find((stop) => stop.value === TEXT_ACTION_DEFAULT_MODEL)?.value)
  const shownStop = stops.find((stop) => stop.value === level)
  // A value no stop offers (set by Arguments) is named rather than left blank.
  const unset = modeOn
    ? undefined
    : choices.find((choice) => choice.value === current && !stops.includes(choice))
  const agentDefault =
    descriptor?.valueSource === 'unknown' &&
    current === undefined &&
    shownStop === undefined &&
    stops.length > 0 &&
    descriptor.disabledReason !== 'models-loading'
  const name = (choice: { value: string; label: string }) =>
    nativeChatSessionChoiceLabel(choice, say, descriptor?.id ?? 'effort')
  const title =
    modeOn && mode
      ? name(mode)
      : shownStop
        ? name(shownStop)
        : unset
          ? name(unset)
          : agentDefault
            ? translate('agentPicker.effortDefault', 'Default')
            : '—'
  const shownLevel = modeOn && mode ? mode.value : (shownStop?.value ?? 'none')
  const reason = descriptor
    ? nativeChatSessionOptionDisabledReason(descriptor.disabledReason, say)
    : null
  const modeKind = (mode?.value as PasseroEffortMode | undefined) ?? agentMode
  const setMode = (on: boolean) => {
    if (!descriptor || !mode) {
      return
    }
    const next = on ? mode.value : levelUnderMode(stops, remembered, mode.value)
    if (next) {
      onSet(descriptor, next)
    }
  }
  return (
    <div data-passero-level={shownLevel} className="flex flex-col gap-2.5">
      <div className="flex h-7 items-center">
        <span data-passero-level-ink="" className="flex w-7 shrink-0">
          <Zap className="size-3.5" />
        </span>
        <b
          data-passero-level-ink=""
          aria-live="polite"
          className="min-w-0 flex-1 truncate text-center text-[15px] font-semibold tracking-wide"
        >
          {title}
        </b>
        <span className="flex min-w-7 shrink-0 justify-end gap-1">
          {speed.map((option) => (
            <SpeedControl key={option.id} descriptor={option} onSet={onSet} />
          ))}
        </span>
      </div>
      <div className="flex items-center gap-2.5">
        <NativeChatEffortSlider
          stops={stops.map((stop) => ({ value: stop.value, label: name(stop), name: name(stop) }))}
          value={level}
          onValueChange={(value) => descriptor && onSet(descriptor, value)}
          ariaLabel={descriptor ? nativeChatSessionOptionLabel(descriptor, say) : say('effort')}
          emptyReason={reason ?? say('noEffortLevels')}
          labelSizers={[]}
          unsetLabel={
            unset ? name(unset) : !agentDefault && stops.length ? say('notSet') : undefined
          }
          unsetText={agentDefault ? title : undefined}
          disabled={off}
          dimmed={modeOn}
          className="[&>span:first-child]:hidden"
        />
        {modeKind ? (
          <Toggle
            variant="chip"
            size="xs"
            data-passero-mode={modeKind}
            aria-label={
              mode ? name(mode) : modeKind === PERSISTENT_EFFORT ? 'Persistent' : say('ultracode')
            }
            pressed={modeOn}
            disabled={off || !mode}
            onPressedChange={setMode}
          >
            {modeKind === PERSISTENT_EFFORT ? (
              <InfinityIcon className="size-4" />
            ) : (
              <>
                <Workflow className="size-3.5" />
                {mode ? name(mode) : say('ultracode')}
              </>
            )}
          </Toggle>
        ) : null}
      </div>
      {off && reason ? <p className="text-xs text-muted-foreground">{reason}</p> : null}
    </div>
  )
}

function SpeedControl({
  descriptor,
  onSet
}: {
  descriptor: SessionOptionDescriptor
  onSet: OnSet
}): React.JSX.Element | null {
  const off = !descriptor.settable
  if (descriptor.kind.type === 'boolean') {
    return (
      <Toggle
        variant="chip"
        size="xs"
        pressed={descriptor.kind.currentValue}
        disabled={off}
        onPressedChange={(on) => onSet(descriptor, on)}
      >
        <Zap className="size-3" />
        {say('fast')}
      </Toggle>
    )
  }
  const tiers = speedButtonTiers(descriptor)
  if (!tiers || descriptor.kind.type !== 'select') {
    return null
  }
  return (
    <NativeChatSessionSpeedButton
      label={say('speed')}
      standard={tiers.standard}
      tiers={tiers.tiers}
      current={descriptor.kind.currentValue}
      disabled={off}
      onSet={(value) => onSet(descriptor, value)}
    />
  )
}
