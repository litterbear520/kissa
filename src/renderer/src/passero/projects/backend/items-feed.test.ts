// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { LeadRecord } from './home-record'
import type { FeedRead, FeedState, Message, Run, WorkerRow } from './items-build'

const host = vi.hoisted(() => ({
  answer: new Map<string, (params: Record<string, unknown>) => unknown>()
}))
vi.mock('./lead-launch', () => ({
  rpc: async (method: string, params: Record<string, unknown>) => {
    const reply = host.answer.get(method)
    if (!reply) {
      throw new Error(`no ${method}`)
    }
    return reply(params)
  }
}))

const { buildItems } = await import('./items-build')
const { installItemsFeed, refreshItems } = await import('./items-feed')
const { openHomeRecord } = await import('./home-state')
const { useHomeStore } = await import('../store')
const { EMPTY_RECORD } = await import('./home-record')

const CHAT = { agent: 'claude', model: null, effort: null, surface: 'chat' as const }

function lead(over: Partial<LeadRecord>): LeadRecord {
  return {
    workspaceId: 'folder:p',
    launch: CHAT,
    address: null,
    terminal: null,
    tabId: 'tab',
    former: [],
    runs: [],
    ...over
  }
}

function worker(over: Partial<WorkerRow> = {}, categories: string[] = []): WorkerRow {
  return {
    dispatchId: 'd1',
    taskId: 'task1',
    runId: 'run1',
    workerState: 'ready',
    agentTerminalHandle: 'term_w',
    resource: null,
    projection: {
      provider: null,
      host: { kind: 'local', id: 'local' },
      outcome: 'in_progress',
      stage: { activity: 'working', detail: null },
      attention: { categories }
    },
    ...over
  }
}

function mail(id: string, over: Partial<Message> = {}): Message {
  return {
    id,
    from_handle: 'dispatch:d1',
    to_handle: 'run:run1',
    type: 'question',
    subject: 'Question',
    body: `${id}?`,
    payload: null,
    thread_id: id,
    sequence: 1,
    created_at: '2026-12-16 10:00:00',
    ...over
  }
}

const answerTo = (question: string, sequence: number): Message =>
  mail(`re-${question}`, {
    from_handle: 'run:run1',
    to_handle: 'dispatch:d1',
    type: 'status',
    thread_id: question,
    sequence
  })

function feed(
  c: { address?: string; terminal?: string; former?: string[]; runs?: string[] },
  workers: WorkerRow[],
  messages: Message[],
  extra: Partial<FeedRead> = {}
): FeedRead {
  const runs: Run[] = [{ id: 'run1', coordinator_handle: null }]
  return {
    coordinators: [{ owner: 'project:p', lead: lead(c) }],
    runs,
    sessionRuns: new Map(),
    perRun: new Map([['run1', { workers, tasks: [], mail: messages }]]),
    places: new Map(),
    terminals: new Map(),
    repos: [],
    ...extra
  }
}

const fresh = (over: Partial<FeedState> = {}): FeedState => ({
  prior: {},
  resolved: {},
  answered: new Set(),
  ...over
})

describe('whose Workers they are', () => {
  it('gives a chat Lead the Workers its session started, though no Run names it', () => {
    const read = feed({ address: 'orca_session_id:s1' }, [worker()], [], {
      sessionRuns: new Map([['orca_session_id:s1', new Set(['run1'])]])
    })
    read.places.set('d1', { worktreeId: 'wt', paneKey: null, chatSessionId: 'chat-w' })
    const built = buildItems(read, fresh())
    expect(built.items.map((i) => [i.id, i.owner])).toEqual([['d1', 'project:p']])
    expect(built.items[0]?.session).toMatchObject({ worktreeId: 'wt', chatSessionId: 'chat-w' })
    expect(built.links.get('d1')?.coordinator).toBe('orca_session_id:s1')
    expect(buildItems({ ...read, sessionRuns: new Map() }, fresh()).items).toEqual([])
  })

  it('keeps the Workers of an earlier Lead with the Project after it starts again', () => {
    const read = feed({ address: 'orca_session_id:s2', former: ['term_old'] }, [worker()], [], {
      runs: [{ id: 'run1', coordinator_handle: 'term_old' }]
    })
    const built = buildItems(read, fresh())
    expect(built.items[0]?.owner).toBe('project:p')
    expect(built.links.get('d1')?.coordinator).toBe('term_old')
    expect(built.claimed).toEqual([{ owner: 'project:p', run: 'run1' }])
  })

  it('keeps a Run it saw once, after Orca forgets the closed Lead coordinated it', () => {
    const read = feed({ runs: ['run1'] }, [worker()], [])
    const built = buildItems(read, fresh())
    expect(built.items[0]?.owner).toBe('project:p')
    expect(built.claimed).toEqual([])
  })
})

describe('question cards', () => {
  const asking = (messages: Message[], state = fresh()) =>
    buildItems(
      feed({ terminal: 'term_L' }, [worker({}, ['input'])], messages, {
        runs: [{ id: 'run1', coordinator_handle: 'term_L' }]
      }),
      state
    ).items[0]

  it('asks the newest open question by the host’s order, not by the second it was written', () => {
    const item = asking([mail('B', { sequence: 2 }), mail('A', { sequence: 1 })])
    expect(item?.status).toBe('decide')
    expect(item?.ask?.question).toBe('B?')
    expect(item?.ask?.id).toBe('B')
  })

  it('goes back to an older question still open once the newer one is answered', () => {
    const item = asking([mail('A', { sequence: 1 }), mail('B', { sequence: 2 }), answerTo('B', 3)])
    expect(item?.ask?.id).toBe('A')
  })

  it('keeps the answer in flight, and opens the card again after a failed send', () => {
    const sent = { ...asking([mail('A')])!, status: 'run' as const }
    const picked = { ...sent, ask: { ...sent.ask!, picked: 'own' as const, ownAnswer: '用 B' } }
    const inFlight = asking([mail('A')], fresh({ prior: { d1: picked } }))
    expect(inFlight?.ask?.picked).toBe('own')
    expect(inFlight?.status).toBe('run')
    const failed = { ...picked, status: 'decide' as const, ask: { ...picked.ask, picked: null } }
    const again = asking([mail('A')], fresh({ prior: { d1: failed } }))
    expect(again?.status).toBe('decide')
    expect(again?.ask?.picked).toBeNull()
    expect(again?.ask?.id).toBe('A')
  })
})

describe('what needs the user', () => {
  const one = (w: WorkerRow, state = fresh(), messages: Message[] = []) =>
    buildItems(
      feed({ terminal: 'term_L' }, [w], messages, {
        runs: [{ id: 'run1', coordinator_handle: 'term_L' }]
      }),
      state
    )

  it('puts approval, guidance and unverifiable under decide with the reason', () => {
    for (const category of ['approval', 'guidance', 'unverifiable']) {
      const w = worker({}, [category])
      w.projection!.stage.detail = 'rm -rf build'
      const item = one(w).items[0]
      expect(item?.status).toBe('decide')
      expect(item?.summary).toContain('rm -rf build')
    }
  })

  it('reads the real worker states', () => {
    expect(one(worker({ projection: undefined, workerState: 'succeeded' })).items[0]?.status).toBe(
      'review'
    )
    const unverified = worker()
    unverified.projection!.outcome = 'finished_unverified'
    expect(one(unverified).items[0]?.status).toBe('review')
    expect(one(worker()).items[0]?.status).toBe('run')
  })

  it('keeps a resolved Worker resolved until something newer happens to it', () => {
    const done = worker()
    done.projection!.outcome = 'succeeded'
    const at = Date.parse('2026-12-16T10:00:30Z')
    const old = [mail('r', { type: 'worker_done', created_at: '2026-12-16 10:00:00' })]
    const quiet = one(done, fresh({ resolved: { d1: at } }), old)
    expect(quiet.items[0]?.status).toBe('done')
    expect(quiet.reopened).toEqual([])
    const later = [...old, mail('n', { type: 'status', created_at: '2026-12-16 10:01:00' })]
    const woke = one(done, fresh({ resolved: { d1: at } }), later)
    expect(woke.items[0]?.status).toBe('review')
    expect(woke.reopened).toEqual(['d1'])
  })

  it('never hides an open question behind a resolved mark', () => {
    const built = one(worker({}, ['input']), fresh({ resolved: { d1: Number.MAX_SAFE_INTEGER } }), [
      mail('A')
    ])
    expect(built.items[0]?.status).toBe('decide')
    expect(built.reopened).toEqual(['d1'])
  })
})

describe('refreshing', () => {
  afterEach(() => {
    host.answer.clear()
    vi.useRealTimers()
  })

  function home(): void {
    openHomeRecord('/home', {
      ...EMPTY_RECORD,
      router: { ...lead({ terminal: 'term_L' }), worker: CHAT }
    })
    useHomeStore.setState({ items: {}, workers: {} })
    host.answer.set('orchestration.runList', () => ({
      runs: [{ id: 'run1', coordinator_handle: 'term_L' }]
    }))
    host.answer.set('terminal.list', () => ({ terminals: [] }))
    host.answer.set('orchestration.workerList', () => ({ workers: [worker({}, ['input'])] }))
    host.answer.set('orchestration.taskList', () => ({ tasks: [] }))
  }

  it('lets only the newest of two overlapping refreshes write', async () => {
    home()
    let late!: (value: unknown) => void
    host.answer.set('orchestration.inbox', () => new Promise((resolve) => (late = resolve)))
    const slow = refreshItems()
    await vi.waitFor(() => expect(late).toBeTypeOf('function'))
    host.answer.set('orchestration.inbox', () => ({ messages: [mail('D', { sequence: 2 })] }))
    await refreshItems()
    expect(useHomeStore.getState().items.d1?.ask?.id).toBe('D')
    late({ messages: [mail('C')] })
    await slow
    expect(useHomeStore.getState().items.d1?.ask?.id).toBe('D')
  })

  it('schedules nothing and writes nothing once stopped', async () => {
    home()
    vi.useFakeTimers()
    let late!: (value: unknown) => void
    host.answer.set('orchestration.inbox', () => new Promise((resolve) => (late = resolve)))
    const stop = installItemsFeed()
    await vi.advanceTimersByTimeAsync(0)
    await vi.waitFor(() => expect(late).toBeTypeOf('function'))
    stop()
    late({ messages: [mail('C')] })
    await vi.advanceTimersByTimeAsync(0)
    expect(vi.getTimerCount()).toBe(0)
    expect(useHomeStore.getState().items.d1).toBeUndefined()
  })
})
