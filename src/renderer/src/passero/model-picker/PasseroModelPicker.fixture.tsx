import { defineFixture } from '../../component-fixtures/component-fixture'
import type {
  AgentPickerDraft,
  AgentPickerEntry
} from '../../../../shared/agent-launch/picker/agent-launch-picker'
import type {
  SessionOptionDescriptor,
  SessionOptionsSurface
} from '../../../../shared/native-chat/input/native-chat-session-options'
import { useState } from 'react'
import { NativeChatSessionOptionPickers } from '@/components/native-chat/session/options/controls/NativeChatSessionOptionPickers'
import type { NewTabAgentMenuModel } from '@/components/agent/launch-menu/new-tab-agent-menu-model'
import { PasseroLaunchModelPicker } from './PasseroLaunchModelPicker'

const LEVEL_LABELS: Record<string, string> = {
  minimal: 'Minimal',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra high',
  max: 'Max',
  ultra: 'Ultra',
  persistent: 'Persistent',
  ultracode: 'Ultracode'
}
const CLAUDE_LEVELS = ['low', 'medium', 'high', 'xhigh', 'max']
const CODEX_LEVELS = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra', 'persistent']
const ANTIGRAVITY_LEVELS = ['low', 'medium', 'high', 'xhigh']

type Agent = 'claude' | 'codex' | 'antigravity'
type ModelSpec = { id: string; name: string; levels: string[] }

const choices = (levels: readonly string[]) =>
  levels.map((value) => ({ value, label: LEVEL_LABELS[value] ?? value }))

const upTo = (levels: readonly string[], ceiling: string) =>
  levels.slice(0, levels.indexOf(ceiling) + 1)

const MODELS: Record<Agent, ModelSpec[]> = {
  claude: [
    { id: 'opus', name: 'Opus 5.5', levels: [...CLAUDE_LEVELS, 'ultracode'] },
    { id: 'fable', name: 'Fable 5.1', levels: [...CLAUDE_LEVELS, 'ultracode'] },
    { id: 'sonnet', name: 'Sonnet 5.5', levels: [...CLAUDE_LEVELS, 'ultracode'] },
    { id: 'haiku', name: 'Haiku 5.5', levels: upTo(CLAUDE_LEVELS, 'high') }
  ],
  codex: [
    { id: 'gpt-6.3-astra', name: 'gpt-6.3-astra', levels: CODEX_LEVELS },
    { id: 'gpt-6.2-sol', name: 'gpt-6.2-sol', levels: upTo(CODEX_LEVELS, 'ultra') },
    { id: 'gpt-6.2-astra', name: 'gpt-6.2-astra', levels: upTo(CODEX_LEVELS, 'ultra') },
    { id: 'gpt-6.1-terra', name: 'gpt-6.1-terra', levels: upTo(CODEX_LEVELS, 'max') },
    { id: 'gpt-6.1-sol', name: 'gpt-6.1-sol', levels: upTo(CODEX_LEVELS, 'xhigh') },
    { id: 'gpt-6-mini', name: 'gpt-6-mini', levels: ['medium'] }
  ],
  antigravity: [
    { id: 'gemini-4-neon', name: 'Gemini 4 Neon', levels: ANTIGRAVITY_LEVELS },
    { id: 'gemini-4-flash', name: 'Gemini 4 Flash', levels: upTo(ANTIGRAVITY_LEVELS, 'high') },
    { id: 'gemini-4-nano', name: 'Gemini 4 Nano', levels: [] }
  ]
}

const LABELS: Record<Agent, string> = {
  claude: 'Claude',
  codex: 'Codex',
  antigravity: 'Antigravity'
}

const AGENTS: Agent[] = ['claude', 'codex', 'antigravity']

const entries: AgentPickerEntry[] = AGENTS.map((agent) => ({
  agent,
  label: LABELS[agent],
  rows: [{ kind: 'cli', agent, chat: true as const }],
  surfaces: ['chat', 'terminal'],
  defaultSurface: 'chat',
  terminal: {},
  structured: { model: MODELS[agent][0]!.id },
  catalog: {
    origin: 'probe',
    fetchedAt: 1,
    models: MODELS[agent].map((model, index) => ({
      id: model.id,
      label: model.name,
      isDefault: index === 0,
      efforts: choices(model.levels)
    }))
  },
  catalogRead: 'settled'
}))

function snapshot(agent: Agent, model: string, effort: string): SessionOptionDescriptor[] {
  const spec = MODELS[agent].find((candidate) => candidate.id === model)!
  return [
    {
      id: 'model',
      category: 'model',
      label: 'Model',
      transport: 'agent-session',
      settable: true,
      valueSource: 'reported',
      kind: {
        type: 'select',
        currentValue: model,
        choices: MODELS[agent].map((candidate) => ({ value: candidate.id, label: candidate.name }))
      }
    },
    {
      id: 'effort',
      category: 'thought_level',
      label: 'Effort',
      transport: 'agent-session',
      settable: true,
      valueSource: 'reported',
      kind: { type: 'select', currentValue: effort, choices: choices(spec.levels) }
    }
  ]
}

function Picker({
  agent,
  model,
  effort
}: {
  agent: Agent
  model: string
  effort: string
}): React.JSX.Element {
  const live = snapshot(agent, model, effort)
  const answer = async () => ({ ok: true as const, snapshot: live })
  const surface: SessionOptionsSurface = {
    getSnapshot: () => live,
    subscribe: () => () => {},
    setOption: answer,
    invokeAction: answer
  }
  return (
    <div className="native-chat-appearance flex min-h-[520px] flex-col justify-end bg-chat-pane p-4">
      <div className="flex items-center justify-end rounded-xl border border-chat-composer-border bg-chat-composer-surface px-2.5 py-2 shadow-xs">
        <NativeChatSessionOptionPickers
          surface={surface}
          snapshot={live}
          isWorking={false}
          harnessSwitch={{
            activeAgent: agent,
            pendingSwitch: null,
            selectedAgent: agent,
            switching: false,
            entries,
            switchTo: async () => true
          }}
          defaultOpen
        />
      </div>
    </div>
  )
}

const picker = (agent: Agent, model: string, effort: string) =>
  defineFixture({
    width: 420,
    render: () => <Picker agent={agent} model={model} effort={effort} />
  })

export const claudeHigh = picker('claude', 'opus', 'high')
export const claudeMax = picker('claude', 'opus', 'max')
export const claudeUltracode = picker('claude', 'opus', 'ultracode')
export const codexMedium = picker('codex', 'gpt-6.3-astra', 'medium')
export const codexUltra = picker('codex', 'gpt-6.2-sol', 'ultra')
export const codexPersistent = picker('codex', 'gpt-6.3-astra', 'persistent')
export const codexNoPersistent = picker('codex', 'gpt-6.1-sol', 'xhigh')
export const antigravityHigh = picker('antigravity', 'gemini-4-neon', 'high')
export const codexOneLevel = picker('codex', 'gpt-6-mini', 'medium')
export const antigravityNoLevels = picker('antigravity', 'gemini-4-nano', '')

const menuModel: NewTabAgentMenuModel = {
  state: 'settled',
  rows: entries.flatMap((entry) => entry.rows),
  detection: {
    detectedIds: entries.map((entry) => entry.agent),
    isLoading: false,
    isRefreshing: false,
    detectionFailed: false,
    needsServerUpdate: false,
    refresh: async () => entries.map((entry) => entry.agent)
  }
}

function GreetingPicker({ draft }: { draft: AgentPickerDraft }): React.JSX.Element {
  const [pick, setPick] = useState<{ agent: AgentPickerEntry['agent']; draft?: AgentPickerDraft }>({
    agent: draft.agent,
    draft
  })
  return (
    <div className="native-chat-appearance flex min-h-[520px] flex-col justify-end bg-background p-4">
      <div className="flex items-center justify-end">
        <PasseroLaunchModelPicker
          model={menuModel}
          entries={entries}
          agent={pick.agent}
          value={pick.draft}
          onPick={(agent, next) => setPick({ agent, draft: next })}
        />
      </div>
    </div>
  )
}

const openPill = async () => {
  document
    .querySelector<HTMLElement>('[aria-haspopup="menu"]')
    ?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
  await new Promise((resolve) => setTimeout(resolve, 250))
}

export const greetingClaudeMax = defineFixture({
  width: 420,
  render: () => (
    <GreetingPicker
      draft={{
        agent: 'claude',
        surface: 'chat',
        choices: { model: 'opus', options: { effort: 'max' } }
      }}
    />
  ),
  interact: openPill
})

export const greetingClosed = defineFixture({
  width: 420,
  render: () => (
    <GreetingPicker
      draft={{
        agent: 'codex',
        surface: 'chat',
        choices: { model: 'gpt-6.2-sol', options: { effort: 'ultra' } }
      }}
    />
  )
})
