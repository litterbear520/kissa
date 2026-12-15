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

export const PERSISTENT_EFFORT = 'persistent'

export type PasseroEffortMode = typeof ULTRACODE_EFFORT | typeof PERSISTENT_EFFORT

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

export function anyModelEffortMode(entry: AgentPickerEntry): PasseroEffortMode | null {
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

export function levelWhenModeOff(
  stops: readonly SessionOptionSelectChoice[],
  levelBeforeMode: string | undefined,
  mode: string
): string | undefined {
  if (levelBeforeMode !== undefined && stops.some((stop) => stop.value === levelBeforeMode)) {
    return levelBeforeMode
  }
  if (mode === PERSISTENT_EFFORT) {
    return stops.at(-1)?.value
  }
  return stops.some((stop) => stop.value === 'xhigh') ? 'xhigh' : stops[0]?.value
}

const ENGLISH_ONLY_COPY: ReadonlySet<NativeChatSessionOptionCopyId> = new Set([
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

export const sayPasseroOption: NativeChatSessionOptionSay = (id, values) =>
  (ENGLISH_ONLY_COPY.has(id)
    ? sayNativeChatSessionOptionEnglish
    : sayNativeChatSessionOptionTranslated)(id, values)
