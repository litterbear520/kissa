// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import type { OwnerKey } from '../model'
import { EMPTY_RECORD, type HomeRecord, type Resolved } from './home-record'
import {
  buildItems,
  fromFleetWorker,
  type BuildInput,
  type HostWorker,
  type Question,
  type WorkerRow
} from './items-build'

function host(over: Partial<HostWorker> = {}): HostWorker {
  return {
    dispatchId: 'd1',
    runId: 'run1',
    title: 'T',
    origin: '',
    agent: 'codex',
    model: null,
    state: 'working',
    pendingQuestion: false,
    reasons: [],
    summary: null,
    host: { kind: 'local', id: null },
    worktreeId: 'repo1::/w',
    address: 'term_w',
    paneKey: null,
    chatSessionId: null,
    startedAt: 1000,
    settledAt: null,
    ...over
  }
}

const Q: Question = {
  id: 'q1',
  body: '用哪个？\n- A (推荐) | 快\n- B | 慢',
  payload: JSON.stringify({ options: ['A', 'B'] })
}

function build(
  worker: HostWorker,
  over: Partial<Omit<BuildInput, 'record'>> & {
    resolved?: Record<string, Resolved>
    record?: Partial<HomeRecord>
    owner?: OwnerKey
  } = {}
) {
  const { resolved, record, owner, ...rest } = over
  return buildItems({
    workers: [{ owner: owner ?? 'router', from: 'term_L', agent: 'claude', worker }],
    questions: new Map(worker.pendingQuestion ? [['d1', Q]] : []),
    terminals: new Map([['term_w', { tabId: 'tab', paneKey: 'tab:leaf' }]]),
    repos: [{ id: 'repo1', displayName: 'app' }],
    record: { ...EMPTY_RECORD, ...record, resolved: resolved ?? {} },
    prior: {},
    sending: new Set(),
    ...rest
  })
}

describe('a Worker as the host projects it', () => {
  it('takes its group from the host’s state and open question', () => {
    expect(build(host()).items[0]?.status).toBe('run')
    expect(build(host({ state: 'completed', settledAt: 2 })).items[0]?.status).toBe('review')
    for (const state of ['failed', 'stopped', 'unverifiable'] as const) {
      expect(build(host({ state })).items[0]?.status).toBe('decide')
    }
    const asking = build(host({ pendingQuestion: true })).items[0]
    expect(asking?.status).toBe('decide')
    expect(asking?.ask).toMatchObject({ id: 'q1', question: '用哪个？', recommended: 0 })
  })

  it('says why it waits when no question card does', () => {
    const gate = build(host({ pendingQuestion: true, reasons: ['approval'] }), {
      questions: new Map()
    }).items[0]
    expect(gate?.status).toBe('decide')
    expect(gate?.ask).toBeNull()
    expect(gate?.summary).not.toBe('')
  })

  it('keeps the picked answer while it is being sent', () => {
    const open = build(host({ pendingQuestion: true })).items[0]!
    const picked = { ...open, ask: { ...open.ask!, picked: 1 as const } }
    const item = build(host({ pendingQuestion: true }), {
      prior: { d1: picked },
      sending: new Set(['q1'])
    }).items[0]
    expect(item?.status).toBe('run')
    expect(item?.ask?.picked).toBe(1)
  })

  it('opens where the host says it runs', () => {
    const item = build(host()).items[0]
    expect(item?.session).toMatchObject({
      worktreeId: 'repo1::/w',
      tabId: 'tab',
      paneKey: 'tab:leaf'
    })
    expect(item?.repo).toBe('app')
  })
})

describe('resolved Workers', () => {
  const settled = host({ state: 'completed', settledAt: 50 })

  it('stay resolved while nothing new happens', () => {
    const built = build(settled, {
      resolved: { d1: { at: 9, seen: { question: null, settledAt: 50 } } }
    })
    expect(built.items[0]?.status).toBe('done')
    expect(built.reopened).toEqual([])
  })

  it('come back for a new question or a new settlement', () => {
    const asked = build(host({ pendingQuestion: true }), {
      resolved: { d1: { at: 9, seen: { question: null, settledAt: null } } }
    })
    expect(asked.items[0]?.status).toBe('decide')
    expect(asked.reopened).toEqual(['d1'])
    const reported = build(settled, {
      resolved: { d1: { at: 9, seen: { question: null, settledAt: null } } }
    })
    expect(reported.items[0]?.status).toBe('review')
  })

  it('never hide an open question behind a mark from an older Passero', () => {
    const built = build(host({ pendingQuestion: true }), {
      resolved: { d1: { at: 0, seen: null } }
    })
    expect(built.items[0]?.status).toBe('decide')
    const quiet = build(settled, { resolved: { d1: { at: 0, seen: null } } })
    expect(quiet.items[0]?.status).toBe('done')
    expect(quiet.baselines).toEqual([['d1', { question: null, settledAt: 50 }]])
  })
})

it('keeps a Worker the user moved with that Project, and answers from its real Lead', () => {
  const launch = { agent: 'claude', model: null, effort: null, surface: 'terminal' as const }
  const project: HomeRecord['projects'][string] = {
    workspaceId: 'folder:p',
    launch,
    at: null,
    address: null,
    runs: [],
    glyph: { icon: 'box', color: '#3fb6a8' },
    worker: launch,
    pinned: false,
    archived: false,
    createdAt: 0
  }
  const projects = { P: project }
  const moved = build(host(), { record: { moved: { d1: 'P' }, projects } })
  expect(moved.items[0]?.owner).toBe('project:P')
  expect(moved.links.get('d1')?.coordinator).toBe('term_L')
  expect(build(host(), { record: { moved: { d1: 'Gone' } } }).items[0]?.owner).toBe('router')
})

describe('a terminal Lead’s Worker from its Run’s list', () => {
  const row = (
    over: Partial<NonNullable<WorkerRow['projection']>> = {},
    state = 'ready'
  ): WorkerRow => ({
    dispatchId: 'd1',
    taskId: 't1',
    runId: 'run1',
    workerState: state,
    agentTerminalHandle: 'term_w',
    resource: { worktreeId: 'repo1::/w' },
    projection: {
      provider: { id: 'codex', model: 'gpt-5' },
      host: { kind: 'local', id: 'local' },
      outcome: 'in_progress',
      liveness: { verdict: 'live' },
      stage: { activity: 'working', detail: null },
      attention: { categories: [] },
      ...over
    }
  })
  const task = {
    id: 't1',
    task_title: '选数据',
    spec: '选数据\n细节',
    result: JSON.stringify({ subject: '好了', body: '用 AISHELL-3' }),
    created_at: '2026-12-16 10:00:00',
    completed_at: '2026-12-16 10:05:00'
  }

  it('reads the host’s state the way Orca’s own session list does', () => {
    expect(fromFleetWorker(row(), undefined).state).toBe('working')
    expect(fromFleetWorker(row({ outcome: 'succeeded' }), task).state).toBe('completed')
    expect(fromFleetWorker(row({ outcome: 'failed' }), task).state).toBe('failed')
    expect(fromFleetWorker(row({}, 'stopped'), task).state).toBe('stopped')
    expect(fromFleetWorker(row({ liveness: { verdict: 'unverifiable' } }), task).state).toBe(
      'unverifiable'
    )
    expect(
      fromFleetWorker(row({ attention: { categories: ['input'] } }), task).pendingQuestion
    ).toBe(true)
  })

  it('takes its summary from its own Task, not from mail it received', () => {
    const w = fromFleetWorker(row({ outcome: 'succeeded' }), task)
    expect(w.summary).toBe('用 AISHELL-3')
    expect(w.settledAt).toBe(Date.parse('2026-12-16T10:05:00Z'))
    expect(w.title).toBe('选数据')
  })
})
