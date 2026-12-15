// @vitest-environment happy-dom

import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { NewTabAgentMenuModel } from '@/components/agent/launch-menu/new-tab-agent-menu-model'
import type {
  AgentPickerDraft,
  AgentPickerEntry
} from '../../../../shared/agent-launch/picker/agent-launch-picker'
import type { SessionOptionDescriptor } from '../../../../shared/native-chat/input/native-chat-session-options'
import { TEXT_ACTION_DEFAULT_MODEL } from '../../../../shared/agent-launch/picker/agent-launch-picker-text-action'
import { PasseroEffortArea } from './PasseroEffortArea'
import { PasseroLaunchModelPicker } from './PasseroLaunchModelPicker'

afterEach(cleanup)

const levels = (...values: string[]) => values.map((value) => ({ value, label: value }))
const CODEX_LEVELS = levels('low', 'medium', 'high', 'xhigh', 'ultra', 'persistent')

function entry(
  agent: 'claude' | 'codex',
  label: string,
  models: { id: string; label: string }[] | null,
  efforts = CODEX_LEVELS
): AgentPickerEntry {
  return {
    agent,
    label,
    rows: [{ kind: 'cli', agent, chat: true }],
    surfaces: ['chat', 'terminal'],
    defaultSurface: 'chat',
    terminal: {},
    structured: {},
    catalog: models
      ? {
          origin: 'probe',
          fetchedAt: 1,
          models: models.map((model) => ({ ...model, isDefault: false, efforts }))
        }
      : { origin: 'unknown' },
    catalogRead: 'settled'
  }
}

const effort = (current: string): SessionOptionDescriptor => ({
  id: 'effort',
  category: 'thought_level',
  label: 'Effort',
  transport: 'agent-session',
  settable: true,
  valueSource: 'reported',
  kind: { type: 'select', currentValue: current, choices: CODEX_LEVELS }
})

const codex = entry('codex', 'Codex', [{ id: 'gpt', label: 'GPT' }])

function renderEffort(current: string, onSet: (...args: unknown[]) => void) {
  return render(
    <TooltipProvider>
      <PasseroEffortArea entry={codex} options={[effort(current)]} onSet={onSet} />
    </TooltipProvider>
  )
}

const infinity = () => screen.getByRole('button', { name: /persistent/i })
const lastValue = (onSet: ReturnType<typeof vi.fn>) => onSet.mock.lastCall?.[1]

it('turns Persistent on from the infinity switch and off back to the level picked before it', () => {
  const onSet = vi.fn()
  const view = renderEffort('medium', onSet)
  fireEvent.click(infinity())
  expect(lastValue(onSet)).toBe('persistent')
  view.rerender(
    <TooltipProvider>
      <PasseroEffortArea entry={codex} options={[effort('persistent')]} onSet={onSet} />
    </TooltipProvider>
  )
  fireEvent.click(infinity())
  expect(lastValue(onSet)).toBe('medium')
})

it('still returns to the level picked before the mode after reopening, though another chat opened between', () => {
  const onSet = vi.fn()
  renderEffort('high', onSet)
  fireEvent.click(infinity())
  expect(lastValue(onSet)).toBe('persistent')
  cleanup()
  // Another Codex chat's picker opens at Low and changes nothing.
  renderEffort('low', vi.fn())
  cleanup()
  // Reopened while Persistent is on: the picker's subtree mounts fresh.
  renderEffort('persistent', onSet)
  fireEvent.click(infinity())
  expect(lastValue(onSet)).toBe('high')
})

it("hands Default back when a mode switched on from a launch draft's Default goes off", () => {
  const onSet = vi.fn()
  const withDefault = (current?: string): SessionOptionDescriptor => ({
    ...effort(current ?? ''),
    valueSource: current ? 'reported' : 'default',
    kind: {
      type: 'select',
      currentValue: current,
      choices: [{ value: TEXT_ACTION_DEFAULT_MODEL, label: 'Default' }, ...CODEX_LEVELS]
    }
  })
  const view = render(
    <TooltipProvider>
      <PasseroEffortArea entry={codex} options={[withDefault()]} onSet={onSet} />
    </TooltipProvider>
  )
  fireEvent.click(infinity())
  expect(lastValue(onSet)).toBe('persistent')
  view.rerender(
    <TooltipProvider>
      <PasseroEffortArea entry={codex} options={[withDefault('persistent')]} onSet={onSet} />
    </TooltipProvider>
  )
  fireEvent.click(infinity())
  expect(lastValue(onSet)).toBe(TEXT_ACTION_DEFAULT_MODEL)
})

const MODELS = [
  { id: 'sonnet', label: 'Sonnet 5.5' },
  { id: 'org/custom-7', label: 'Custom Seven' }
]
const ENTRIES = [
  entry('claude', 'Claude', MODELS, levels('low', 'high')),
  entry('codex', 'Codex', [{ id: 'gpt', label: 'GPT' }])
]
const MENU: NewTabAgentMenuModel = {
  state: 'settled',
  rows: ENTRIES.flatMap((row) => row.rows),
  detection: {
    detectedIds: ['claude', 'codex'],
    isLoading: false,
    isRefreshing: false,
    detectionFailed: false,
    needsServerUpdate: false,
    refresh: async () => ['claude', 'codex']
  }
}

function renderLaunch(props: {
  entries?: AgentPickerEntry[]
  cli?: boolean
  value?: Parameters<typeof PasseroLaunchModelPicker>[0]['value']
  onPick?: (...args: unknown[]) => void
}) {
  return render(
    <TooltipProvider>
      <PasseroLaunchModelPicker
        model={MENU}
        entries={props.entries ?? ENTRIES}
        agent="claude"
        value={props.value}
        cli={props.cli}
        onPick={props.onPick ?? vi.fn()}
      />
    </TooltipProvider>
  )
}

const pill = () => screen.getByRole('button', { name: /^Select agent/ })
async function openPill() {
  await act(async () =>
    fireEvent.pointerDown(pill(), { button: 0, ctrlKey: false, pointerType: 'mouse' })
  )
}

it('keeps the greeting page in CLI mode when a model is picked there', async () => {
  const onPick = vi.fn()
  renderLaunch({ cli: true, onPick })
  await openPill()
  await act(async () => fireEvent.click(screen.getByRole('option', { name: 'Sonnet 5.5' })))
  const [agent, draft, , surface] = onPick.mock.lastCall ?? []
  expect(agent).toBe('claude')
  expect(draft).toMatchObject({ surface: 'terminal', choices: { model: 'sonnet' } })
  expect(surface).toBeUndefined()
})

it('switches the greeting page to another agent from its tab', async () => {
  const onPick = vi.fn()
  renderLaunch({ onPick })
  await openPill()
  await act(async () => fireEvent.click(screen.getByRole('tab', { name: 'Codex' })))
  expect(onPick.mock.lastCall?.[0]).toBe('codex')
})

it("brings back an agent's picked model after going to another agent's tab and back", async () => {
  const onPick = vi.fn()
  // The greeting page keeps the last pick and passes it back, as NewChatComposer does.
  function Page() {
    const [pick, setPick] = useState<{
      agent: AgentPickerEntry['agent']
      draft?: AgentPickerDraft
    }>({
      agent: 'claude'
    })
    return (
      <TooltipProvider>
        <PasseroLaunchModelPicker
          model={MENU}
          entries={ENTRIES}
          agent={pick.agent}
          value={pick.draft}
          onPick={(agent, draft) => {
            onPick(agent, draft)
            setPick({ agent, draft })
          }}
        />
      </TooltipProvider>
    )
  }
  render(<Page />)
  await openPill()
  await act(async () => fireEvent.click(screen.getByRole('option', { name: 'Custom Seven' })))
  await act(async () => fireEvent.click(screen.getByRole('tab', { name: 'Codex' })))
  await act(async () => fireEvent.click(screen.getByRole('tab', { name: 'Claude' })))
  const [agent, draft] = onPick.mock.lastCall ?? []
  expect(agent).toBe('claude')
  expect(draft).toMatchObject({ choices: { model: 'org/custom-7' } })
  expect(pill().textContent).toContain('Custom Seven')
})

it('opens on a typed key with that key already in the search', async () => {
  renderLaunch({})
  pill().focus()
  await act(async () => fireEvent.keyDown(pill(), { key: 'g' }))
  expect(document.querySelector<HTMLInputElement>('[cmdk-input]')?.value).toBe('g')
})

it('keeps a picked model named after its listing closes', async () => {
  const onPick = vi.fn()
  const view = renderLaunch({ onPick })
  await openPill()
  await act(async () => fireEvent.click(screen.getByRole('option', { name: 'Custom Seven' })))
  const draft = onPick.mock.lastCall?.[1]
  expect(draft).toMatchObject({ choices: { model: 'org/custom-7' } })
  view.rerender(
    <TooltipProvider>
      <PasseroLaunchModelPicker
        model={MENU}
        entries={[entry('claude', 'Claude', null), ENTRIES[1]!]}
        agent="claude"
        value={draft}
        onPick={onPick}
      />
    </TooltipProvider>
  )
  expect(pill().textContent).toContain('Custom Seven')
})
