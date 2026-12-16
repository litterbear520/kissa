// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { WorkerRow } from './items-build'

const host = vi.hoisted(() => ({
  answer: new Map<string, (params: Record<string, unknown>) => unknown>()
}))
const call = async (method: string, params: Record<string, unknown>) => {
  const reply = host.answer.get(method)
  if (!reply) {
    throw new Error(`no ${method}`)
  }
  return reply(params)
}
vi.mock('./lead-launch', () => ({
  rpc: call,
  listTerminals: async () => [],
  paneOf: () => null
}))
vi.mock('./project-leads', () => ({ syncLeads: async () => {} }))

const { installItemsFeed, refreshItems } = await import('./items-feed')
const { currentRecord, openHomeRecord } = await import('./home-state')
const { useHomeStore, homeActions } = await import('../store')
const { EMPTY_RECORD } = await import('./home-record')

const LAUNCH = { agent: 'claude', model: null, effort: null, surface: 'terminal' as const }

function waiting(): WorkerRow {
  return {
    dispatchId: 'd1',
    taskId: 't1',
    runId: 'run1',
    workerState: 'ready',
    agentTerminalHandle: 'term_w',
    resource: null,
    projection: {
      provider: null,
      host: { kind: 'local', id: 'local' },
      outcome: 'in_progress',
      liveness: { verdict: 'live' },
      stage: { activity: 'waiting', detail: null },
      attention: { categories: ['input'] }
    }
  }
}

const question = (id: string, sequence: number) => ({
  id,
  from_handle: 'term_w',
  type: 'question',
  body: `${id}?`,
  payload: null,
  thread_id: id,
  sequence
})
const chatter = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `m${i}`,
    from_handle: 'term_other',
    type: 'status',
    body: '',
    payload: null,
    thread_id: null,
    sequence: 1000 + i
  }))

beforeEach(() => {
  openHomeRecord('/home', {
    ...EMPTY_RECORD,
    router: {
      workspaceId: 'folder:r',
      launch: LAUNCH,
      worker: LAUNCH,
      at: { kind: 'terminal', handle: 'term_L', pane: null },
      address: 'term_L',
      runs: []
    }
  })
  Object.assign(window, {
    api: {
      fs: {
        pathExists: async () => true,
        createDir: async () => {},
        writeFile: async () => ({ ok: true })
      }
    }
  })
  useHomeStore.setState({ items: {}, workers: {} })
  host.answer.set('orchestration.runList', () => ({
    runs: [{ id: 'run1', coordinator_handle: 'term_L' }]
  }))
  host.answer.set('orchestration.workerList', () => ({ workers: [waiting()] }))
  host.answer.set('orchestration.taskList', () => ({ tasks: [] }))
})

afterEach(() => {
  host.answer.clear()
  vi.useRealTimers()
})

it('finds a waiting question past the newest 200 messages of its Run', async () => {
  const limits: unknown[] = []
  host.answer.set('orchestration.inbox', ({ limit }) => {
    limits.push(limit)
    const all = [question('Q', 1), ...chatter(500)]
    return { messages: all.toSorted((a, b) => b.sequence - a.sequence).slice(0, Number(limit)) }
  })
  await refreshItems()
  expect(useHomeStore.getState().items.d1?.ask?.id).toBe('Q')
  expect(limits).toEqual([200, 2000])
})

it('lets only the newest of two overlapping refreshes write', async () => {
  let late!: (value: unknown) => void
  host.answer.set('orchestration.inbox', () => new Promise((resolve) => (late = resolve)))
  const slow = refreshItems()
  await vi.waitFor(() => expect(late).toBeTypeOf('function'))
  host.answer.set('orchestration.inbox', () => ({ messages: [question('D', 2)] }))
  await refreshItems()
  expect(useHomeStore.getState().items.d1?.ask?.id).toBe('D')
  late({ messages: [question('C', 1)] })
  await slow
  expect(useHomeStore.getState().items.d1?.ask?.id).toBe('D')
})

it('keeps a reopen made while the resolve was still answering the question', async () => {
  host.answer.set('orchestration.inbox', () => ({ messages: [question('Q', 1)] }))
  let replied!: (value: unknown) => void
  host.answer.set('orchestration.reply', () => new Promise((resolve) => (replied = resolve)))
  host.answer.set('orchestration.send', () => ({}))
  vi.useFakeTimers()
  const stop = installItemsFeed()
  await vi.advanceTimersByTimeAsync(0)
  await vi.waitFor(() => expect(useHomeStore.getState().items.d1?.ask?.id).toBe('Q'))
  homeActions.resolve(['d1'])
  homeActions.reopen('d1')
  replied({})
  await vi.advanceTimersByTimeAsync(10)
  expect(currentRecord().resolved.d1).toBeUndefined()
  stop()
})

it('schedules nothing and writes nothing once stopped', async () => {
  vi.useFakeTimers()
  let late!: (value: unknown) => void
  host.answer.set('orchestration.inbox', () => new Promise((resolve) => (late = resolve)))
  const stop = installItemsFeed()
  await vi.advanceTimersByTimeAsync(0)
  await vi.waitFor(() => expect(late).toBeTypeOf('function'))
  stop()
  late({ messages: [question('C', 1)] })
  await vi.advanceTimersByTimeAsync(0)
  expect(vi.getTimerCount()).toBe(0)
  expect(useHomeStore.getState().items.d1).toBeUndefined()
})
