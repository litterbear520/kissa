import { translate } from '@/i18n/i18n'
import {
  workerResultSummary,
  type OrchestrationSessionWorker,
  type OrchestrationSessionWorkerState
} from '../../../../../shared/orchestration-session-workers'
import { isStructuredWorkerHandle } from '../../../../../shared/orchestration/workers/structured-worker-handle'
import { projectKey, type Ask, type ItemStatus, type OwnerKey, type WorkItem } from '../model'
import { parseAsk } from './ask-format'
import { isRecord, reopens, type HomeRecord, type Seen } from './home-record'

/** One Worker as Orca's host projects it: a chat Lead's from `orchestration.sessionWorkers`, a
 *  terminal Lead's from its Run's worker list (Orca keys no projection on a terminal coordinator). */
export type HostWorker = {
  dispatchId: string
  runId: string
  title: string
  origin: string
  agent: string | null
  model: string | null
  state: OrchestrationSessionWorkerState
  /** It asked, or awaits a decision gate, and has no answer yet. */
  pendingQuestion: boolean
  /** Why it waits, when the host names it; a chat's list says only that it waits. */
  reasons: readonly string[]
  summary: string | null
  host: { kind: 'local' | 'remote'; id: string | null }
  worktreeId: string | null
  /** The mailbox address it runs at: its terminal or chat handle. */
  address: string | null
  paneKey: string | null
  chatSessionId: string | null
  startedAt: number
  settledAt: number | null
}

export function fromSessionWorker(w: OrchestrationSessionWorker): HostWorker {
  return {
    dispatchId: w.dispatchId,
    runId: w.runId,
    title: w.title,
    origin: '',
    agent: w.agent,
    model: null,
    state: w.state,
    pendingQuestion: w.pendingQuestion === true,
    reasons: [],
    summary: w.summary ?? w.progressNote ?? null,
    host: { kind: w.host, id: w.hostEnvironmentId ?? null },
    worktreeId: w.worktreeId,
    address: w.address ?? null,
    paneKey: w.paneKey,
    chatSessionId: w.chatSessionId,
    startedAt: w.startedAt,
    settledAt: w.settledAt
  }
}

export type Run = { id: string; coordinator_handle: string | null }
export type WorkerRow = {
  dispatchId: string
  taskId: string
  runId: string
  workerState: string
  agentTerminalHandle: string | null
  resource?: { worktreeId?: string | null } | null
  projection?: {
    provider: { id: string; model: string | null } | null
    host: { kind: 'local' | 'remote'; id: string }
    outcome: string
    liveness: { verdict: string }
    stage: { activity: string; detail: string | null }
    attention: { categories: string[] }
  }
}
export type Task = {
  id: string
  task_title: string | null
  spec: string
  result: string | null
  created_at: string
  completed_at: string | null
}

// Orca writes both SQLite ("2026-12-16 12:09:49", UTC) and ISO times.
function time(at: string | null): number | null {
  const parsed = at ? Date.parse(at.includes('T') ? at : `${at.replace(' ', 'T')}Z`) : Number.NaN
  return Number.isNaN(parsed) ? null : parsed
}

/** Orca's own `sessionWorkerState`, over the same fleet projection its Run list carries. */
function fleetState(w: WorkerRow): OrchestrationSessionWorkerState {
  const p = w.projection
  if (w.workerState === 'stopped' || w.workerState === 'abandoned') {
    return 'stopped'
  }
  if (p?.outcome === 'succeeded') {
    return 'completed'
  }
  const neverBound =
    w.workerState === 'start_unknown' && !w.agentTerminalHandle && p?.host.kind === 'local'
  if (p?.outcome === 'failed' || neverBound) {
    return 'failed'
  }
  if (p?.liveness.verdict === 'exited' && p.stage.activity !== 'done') {
    return 'stopped'
  }
  return p?.liveness.verdict === 'unverifiable' ? 'unverifiable' : 'working'
}

export function fromFleetWorker(w: WorkerRow, task: Task | undefined): HostWorker {
  const p = w.projection
  const categories = p?.attention.categories ?? []
  const state = fleetState(w)
  return {
    dispatchId: w.dispatchId,
    runId: w.runId,
    title: task?.task_title || task?.spec.split('\n')[0] || w.taskId,
    origin: task?.spec ?? '',
    agent: p?.provider?.id ?? null,
    model: p?.provider?.model ?? null,
    state,
    pendingQuestion: categories.includes('input') || categories.includes('approval'),
    reasons: categories,
    summary: (task?.result ? workerResultSummary(task.result) : null) ?? p?.stage.detail ?? null,
    host: { kind: p?.host.kind ?? 'local', id: p?.host.kind === 'remote' ? p.host.id : null },
    worktreeId: w.resource?.worktreeId ?? null,
    address: w.agentTerminalHandle,
    paneKey: null,
    chatSessionId: null,
    startedAt: time(task?.created_at ?? null) ?? 0,
    settledAt:
      state === 'working' || state === 'unverifiable' ? null : time(task?.completed_at ?? null)
  }
}

/** A Worker's open question, as its mail carries it. */
export type Question = { id: string; body: string; payload: string | null }

/** One Worker under the Lead or Router whose Run it is, and the address answers go out from. */
export type Owned = { owner: OwnerKey; from: string; agent: string; worker: HostWorker }

export type BuildInput = {
  workers: readonly Owned[]
  /** Dispatch id → its open question, found when the host said it waits on one. */
  questions: ReadonlyMap<string, Question>
  /** Terminal handle → its tab and pane. */
  terminals: ReadonlyMap<string, { tabId: string; paneKey: string | null }>
  repos: readonly { id: string; displayName: string }[]
  record: Pick<HomeRecord, 'resolved' | 'moved' | 'projects'>
  prior: Readonly<Record<string, WorkItem>>
  /** Questions whose answer this window is sending now. */
  sending: ReadonlySet<string>
}

export type Link = { coordinator: string; seen: Seen }

export type Built = {
  items: WorkItem[]
  links: Map<string, Link>
  /** Resolved marks a newer question or settlement took away. */
  reopened: string[]
  /** Marks from an older Passero, with what this read saw, to keep from now on. */
  baselines: [string, Seen][]
}

// Literal keys, so the catalog extractor sees each one.
const REASONS: readonly [string, () => string][] = [
  ['approval', () => translate('passero.homeBackend.reason.approval', 'Waiting for your approval')],
  ['input', () => translate('passero.homeBackend.reason.input', 'Asked you a question')],
  ['interruption', () => translate('passero.homeBackend.reason.interruption', 'Was interrupted')],
  [
    'unverifiable',
    () => translate('passero.homeBackend.reason.unverifiable', 'Cannot tell whether it still runs')
  ]
]

function reasonOf(w: HostWorker): string {
  const categories = [
    ...w.reasons,
    ...(w.pendingQuestion ? ['input'] : []),
    ...(w.state === 'unverifiable' ? ['unverifiable'] : [])
  ]
  return REASONS.find(([category]) => categories.includes(category))?.[1]() ?? ''
}

function statusOf(w: HostWorker, sending: boolean): ItemStatus {
  if (w.pendingQuestion) {
    return sending ? 'run' : 'decide'
  }
  return w.state === 'working' ? 'run' : w.state === 'completed' ? 'review' : 'decide'
}

function optionsOf(payload: string | null): string[] {
  try {
    const parsed: unknown = payload ? JSON.parse(payload) : null
    const options = isRecord(parsed) ? parsed.options : null
    return Array.isArray(options) ? options.filter((o): o is string => typeof o === 'string') : []
  } catch {
    return []
  }
}

function itemOf(
  { owner, agent, worker: w }: Owned,
  input: BuildInput,
  status: ItemStatus,
  question: Question | undefined,
  resolvedAt: number | null
): WorkItem {
  const prior = input.prior[w.dispatchId]
  let ask: Ask | null = null
  if (question) {
    const kept = prior?.ask?.id === question.id && prior.ask.picked !== null ? prior.ask : null
    ask = kept ?? { ...parseAsk(question.body, optionsOf(question.payload)), id: question.id }
  }
  const place = w.address ? input.terminals.get(w.address) : undefined
  const reason = status === 'decide' && !question ? reasonOf(w) : ''
  return {
    id: w.dispatchId,
    owner,
    kind: 'worker',
    title: w.title,
    summary: reason || w.summary || '',
    origin: w.origin,
    status,
    updatedAt: resolvedAt ?? Math.max(w.startedAt, w.settledAt ?? 0),
    unread: prior ? prior.unread || (prior.status !== status && status !== 'run') : false,
    repo: input.repos.find((r) => w.worktreeId?.startsWith(`${r.id}::`))?.displayName ?? null,
    host: w.host.kind === 'remote' ? (w.host.id ?? '') : '',
    agent: w.agent ?? agent,
    model: w.model,
    effort: null,
    surface: w.chatSessionId || isStructuredWorkerHandle(w.address) ? 'chat' : 'terminal',
    todo: [],
    messages: [],
    ask,
    file: null,
    session: w.worktreeId
      ? {
          worktreeId: w.worktreeId,
          tabId: place?.tabId ?? null,
          hostId: null,
          paneKey: w.paneKey ?? place?.paneKey ?? null,
          chatSessionId: w.chatSessionId
        }
      : null
  }
}

/** Turns the host's Workers into items; a Worker's state, question and place are the host's. */
export function buildItems(input: BuildInput): Built {
  const items: WorkItem[] = []
  const links = new Map<string, Link>()
  const reopened: string[] = []
  const baselines: [string, Seen][] = []
  for (const owned of input.workers) {
    const w = owned.worker
    const question = w.pendingQuestion ? input.questions.get(w.dispatchId) : undefined
    const now: Seen = {
      question: w.pendingQuestion ? (question?.id ?? 'pending') : null,
      settledAt: w.settledAt
    }
    const mark = input.record.resolved[w.dispatchId]
    // An older mark keeps what this read shows, but never an open question.
    const seen = mark?.seen ?? (mark ? { question: null, settledAt: w.settledAt } : null)
    if (mark && !mark.seen && seen) {
      baselines.push([w.dispatchId, seen])
    }
    const back = seen !== null && reopens(seen, now)
    if (back) {
      reopened.push(w.dispatchId)
    }
    const moved = input.record.moved[w.dispatchId]
    const owner = moved && input.record.projects[moved] ? projectKey(moved) : owned.owner
    const done = seen !== null && !back
    const status = done
      ? 'done'
      : statusOf(w, question !== undefined && input.sending.has(question.id))
    items.push(
      itemOf({ ...owned, owner }, input, status, question, done ? (mark?.at ?? null) : null)
    )
    links.set(w.dispatchId, { coordinator: owned.from, seen: now })
  }
  return { items, links, reopened, baselines }
}
