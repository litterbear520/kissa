import { useEffect, useRef, useState } from 'react'
import { Infinity as InfinityIcon, Workflow, Zap } from 'lucide-react'
import { Toggle } from '@/components/ui/toggle'
import { NativeChatEffortSlider } from '@/components/native-chat/session/options/controls/NativeChatEffortSlider'
import { NativeChatSessionOptionRows } from '@/components/native-chat/session/options/controls/NativeChatSessionOptionRows'
import { NativeChatSessionOptionWriteGroup } from '@/components/native-chat/session/options/controls/NativeChatSessionOptionWriteGroup'
import { NativeChatSessionSpeedButton } from '@/components/native-chat/session/options/controls/NativeChatSessionSpeedButton'
import { useTranslate } from '@/i18n/use-translate'
import {
  isReadOnlySessionOptionValue,
  type SessionOptionDescriptor,
  type SessionOptionSelectChoice,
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
  anyModelEffortMode,
  levelWhenModeOff,
  passeroEffortLevels,
  PERSISTENT_EFFORT,
  sayPasseroOption as say
} from './passero-effort-levels'
import './model-picker.css'

type OnSet = (option: SessionOptionDescriptor, value: SessionOptionValue) => void

const NO_PENDING: ReadonlySet<string> = new Set()

// Written when a mode is switched on; outlives the popover, whose subtree unmounts on close.
const levelBeforeModeByAgent = new Map<string, string>()

const isEffortLevels = (descriptor: SessionOptionDescriptor): boolean =>
  descriptor.category === 'thought_level' && descriptor.kind.type === 'select' && !descriptor.action

const isSpeed = (descriptor: SessionOptionDescriptor): boolean =>
  !descriptor.action &&
  ((descriptor.kind.type === 'boolean' && descriptor.id === 'fastMode') ||
    speedButtonTiers(descriptor) !== null)

export function PasseroEffortArea({
  entry,
  options,
  busy = false,
  onSet
}: {
  entry: AgentPickerEntry
  options: readonly SessionOptionDescriptor[]
  busy?: boolean
  onSet: OnSet
}): React.JSX.Element {
  const effort = options.find(isEffortLevels)
  const speed = options.filter(isSpeed)
  const rest = options.filter((option) => !isEffortLevels(option) && !isSpeed(option))
  return (
    <div className="flex shrink-0 flex-col border-t border-border px-3.5 pt-2.5 pb-3.5">
      <NativeChatSessionOptionWriteGroup busy={busy}>
        <EffortLevels
          agent={entry.agent}
          descriptor={effort ?? null}
          agentMode={effort ? anyModelEffortMode(entry) : undefined}
          speed={speed}
          busy={busy}
          onSet={onSet}
        />
      </NativeChatSessionOptionWriteGroup>
      {rest.length ? (
        <div className="mt-2 -mx-2">
          <NativeChatSessionOptionRows
            options={rest}
            shownReason={null}
            pendingIds={busy ? new Set(rest.map((option) => option.id)) : NO_PENDING}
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
  agent,
  descriptor,
  agentMode,
  speed,
  busy,
  onSet
}: {
  agent: string
  descriptor: SessionOptionDescriptor | null
  agentMode: SessionOptionSelectChoice | undefined
  speed: readonly SessionOptionDescriptor[]
  busy: boolean
  onSet: OnSet
}): React.JSX.Element {
  const t = useTranslate()
  const choices = descriptor?.kind.type === 'select' ? descriptor.kind.choices : []
  const current = descriptor?.kind.type === 'select' ? descriptor.kind.currentValue : undefined
  const { stops, mode } = passeroEffortLevels(choices)
  // A model with one level has nothing to slide; it shows that level as a filled bar.
  const fixedLevel = stops.length === 1 && !mode ? stops[0] : undefined
  const noLevels = stops.length === 0 && !mode
  const modeOn = mode !== undefined && current === mode.value
  // The level shown while no mode is on, the launch draft's Default included.
  const plainLevel = modeOn
    ? undefined
    : (current ?? stops.find((stop) => stop.value === TEXT_ACTION_DEFAULT_MODEL)?.value)
  const [levelBeforeMode, setLevelBeforeMode] = useState(() =>
    modeOn ? levelBeforeModeByAgent.get(agent) : plainLevel
  )
  if (plainLevel !== undefined && plainLevel !== levelBeforeMode) {
    setLevelBeforeMode(plainLevel)
  }
  // The slider keeps its drag to itself; its attributes name the stop under the pointer before release.
  const sliderRow = useRef<HTMLDivElement>(null)
  const stopsKey = stops.map((stop) => stop.value).join(' ')
  const [dragged, setDragged] = useState<string>()
  useEffect(() => {
    const slider = sliderRow.current?.querySelector('[role="slider"]')
    if (!slider) {
      return
    }
    const values = stopsKey.split(' ')
    const read = () =>
      setDragged(
        slider.hasAttribute('data-dragging')
          ? values[Number(slider.getAttribute('aria-valuenow'))]
          : undefined
      )
    const observer = new MutationObserver(read)
    observer.observe(slider, {
      attributes: true,
      attributeFilter: ['aria-valuenow', 'data-dragging']
    })
    return () => observer.disconnect()
  }, [stopsKey])
  const draggedStop = stops.find((stop) => stop.value === dragged)
  const off = !descriptor || !descriptor.settable || isReadOnlySessionOptionValue(descriptor)
  const underMode =
    mode && modeOn ? levelWhenModeOff(stops, levelBeforeMode, mode.value) : undefined
  const level = modeOn
    ? mode.value === PERSISTENT_EFFORT
      ? stops.at(-1)?.value
      : underMode
    : plainLevel
  const shownStop = fixedLevel ?? stops.find((stop) => stop.value === level)
  const offTrackChoice = modeOn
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
  const title = draggedStop
    ? name(draggedStop)
    : modeOn && mode
      ? name(mode)
      : shownStop
        ? name(shownStop)
        : offTrackChoice
          ? name(offTrackChoice)
          : agentDefault
            ? t('agentPicker.effortDefault', 'Default')
            : noLevels
              ? (nativeChatSessionOptionDisabledReason(descriptor?.disabledReason, say) ??
                say('noEffortLevels'))
              : '—'
  const shownLevel =
    draggedStop?.value ?? (modeOn && mode ? mode.value : (shownStop?.value ?? 'none'))
  const reason = descriptor
    ? nativeChatSessionOptionDisabledReason(descriptor.disabledReason, say)
    : null
  const modeChoice = mode ?? agentMode
  const setMode = (on: boolean) => {
    if (!descriptor || !mode || busy) {
      return
    }
    if (on && levelBeforeMode !== undefined) {
      levelBeforeModeByAgent.set(agent, levelBeforeMode)
    }
    const next = on ? mode.value : levelWhenModeOff(stops, levelBeforeMode, mode.value)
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
            <span key={option.id} data-option-id={option.id} className="contents">
              <SpeedControl descriptor={option} onSet={onSet} />
            </span>
          ))}
        </span>
      </div>
      <div ref={sliderRow} data-option-id={descriptor?.id} className="flex items-center gap-2.5">
        {fixedLevel || noLevels ? (
          <span
            data-passero-fixed-level={noLevels ? 'empty' : ''}
            role="img"
            aria-label={`${descriptor ? nativeChatSessionOptionLabel(descriptor, say) : say('effort')}: ${title}`}
            className="flex h-7 min-w-0 flex-1 items-center"
          >
            <span className="h-4 w-full rounded-full" />
          </span>
        ) : (
          <NativeChatEffortSlider
            stops={stops.map((stop) => ({
              value: stop.value,
              label: name(stop),
              name: name(stop)
            }))}
            value={level}
            onValueChange={(value) => descriptor && onSet(descriptor, value)}
            ariaLabel={descriptor ? nativeChatSessionOptionLabel(descriptor, say) : say('effort')}
            emptyReason={reason ?? say('noEffortLevels')}
            labelSizers={[]}
            unsetLabel={
              offTrackChoice
                ? name(offTrackChoice)
                : !agentDefault && stops.length
                  ? say('notSet')
                  : undefined
            }
            unsetText={agentDefault ? title : undefined}
            disabled={off}
            dimmed={modeOn}
            busy={busy}
            className="[&>span:first-child]:hidden"
          />
        )}
        {modeChoice ? (
          <Toggle
            variant="chip"
            size="xs"
            data-passero-mode={modeChoice.value}
            aria-label={name(modeChoice)}
            pressed={modeOn}
            disabled={off || !mode}
            onPressedChange={setMode}
          >
            {modeChoice.value === PERSISTENT_EFFORT ? (
              <InfinityIcon className="size-4" />
            ) : (
              <>
                <Workflow className="size-3.5" />
                {name(modeChoice)}
              </>
            )}
          </Toggle>
        ) : null}
      </div>
      {off && reason && !noLevels ? (
        <p className="text-xs text-muted-foreground">{reason}</p>
      ) : null}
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
