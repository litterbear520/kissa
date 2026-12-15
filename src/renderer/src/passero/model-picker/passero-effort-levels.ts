import type { SessionOptionSelectChoice } from '../../../../shared/native-chat/input/native-chat-session-options'
import {
  sayNativeChatSessionOptionEnglish,
  type NativeChatSessionOptionCopyId,
  type NativeChatSessionOptionSay
} from '../../../../shared/native-chat/input/session-options/native-chat-session-option-labels'
import { sayNativeChatSessionOptionTranslated } from '@/components/native-chat/session/options/controls/native-chat-session-option-labels-text'
import type { AgentPickerEntry } from '../../../../shared/agent-launch/picker/agent-launch-picker'
import {
  effortSliderLevels,
  ULTRACODE_EFFORT
} from '@/components/native-chat/session/options/controls/native-chat-effort-levels'

/** Codex's top effort; Passero shows it as a switch beside the track, as Ultracode is for Claude. */
export const PERSISTENT_EFFORT = 'persistent'

export type PasseroEffortMode = typeof ULTRACODE_EFFORT | typeof PERSISTENT_EFFORT

/** The track's stops without the mode values, and the mode this model offers, if any. */
export function passeroEffortLevels(choices: readonly SessionOptionSelectChoice[]): {
  stops: SessionOptionSelectChoice[]
  mode: SessionOptionSelectChoice | undefined
} {
  const { stops, ultracode } = effortSliderLevels(choices)
  const persistent = stops.find((stop) => stop.value === PERSISTENT_EFFORT)
  return {
    stops: stops.filter((stop) => stop !== persistent),
    mode: ultracode ?? persistent
  }
}

/** The mode any of the agent's models offers, so a model without it shows the switch turned off. */
export function agentEffortMode(entry: AgentPickerEntry): PasseroEffortMode | null {
  const values =
    entry.catalog.origin === 'unknown'
      ? []
      : entry.catalog.models.flatMap((model) => model.efforts.map((choice) => choice.value))
  return values.includes(ULTRACODE_EFFORT)
    ? ULTRACODE_EFFORT
    : values.includes(PERSISTENT_EFFORT)
      ? PERSISTENT_EFFORT
      : null
}

/** The level a mode hands back when switched off: the last one picked, else the mode's own fallback. */
export function levelUnderMode(
  stops: readonly SessionOptionSelectChoice[],
  remembered: string | undefined,
  mode: string
): string | undefined {
  if (remembered !== undefined && stops.some((stop) => stop.value === remembered)) {
    return remembered
  }
  if (mode === PERSISTENT_EFFORT) {
    return stops.at(-1)?.value
  }
  return stops.some((stop) => stop.value === 'xhigh') ? 'xhigh' : stops[0]?.value
}

const LEVEL_COPY: ReadonlySet<NativeChatSessionOptionCopyId> = new Set([
  'minimal',
  'low',
  'medium',
  'high',
  'xhigh',
  'max',
  'ultra',
  'ultracode',
  'minimalShort',
  'mediumShort',
  'xhighShort'
])

/** Effort level names stay in English in every UI language, as en.json has them; the rest translates. */
export const sayPasseroOption: NativeChatSessionOptionSay = (id, values) =>
  (LEVEL_COPY.has(id) ? sayNativeChatSessionOptionEnglish : sayNativeChatSessionOptionTranslated)(
    id,
    values
  )
