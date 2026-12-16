import { translate } from '@/i18n/i18n'
import { parseOrcaSessionAddress } from '../../../../../shared/agent-session/identity/orca-session-address'
import { projectKey, type Ask, type ItemStatus, type OwnerKey, type WorkItem } from '../model'
import { parseAsk } from './ask-format'
import { isRecord, type HomeRecord, type LeadRecord } from './home-record'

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
    host: { kind: string; id: string }
    outcome: string
    stage: { activity: string; detail: string | null }
    attention: { categories: string[] }
  }
}
export type Task = {
  id: string
  task_title: string | null
  spec: string
  status: string
  result: string | null
  created_at: string
  completed_at: string | null
}
export type Message = {
  id: string
  from_handle: string
  to_handle: string
  type: string
  subject: string
  body: string
  payload: string | null
  thread_id: string | null
  sequence: number
  created_at: string
}
/** Where a Worker's session is open, so its tab opens the chat or the very pane. */
export type Place = {
  worktreeId?: string | null
  tabId?: string
  paneKey: string | null
  chatSessionId?: string | null
}

export type Coordinator = { owner: OwnerKey; lead: LeadRecord }

/** Everything one refresh read, so turning it into items reads nothing else. */
export type FeedRead = {
  coordinators: Coordinator[]
  runs: Run[]
  /** Session address → the Runs that chat's Dispatches are in; a chat Lead is no Run's coordinator handle. */
  sessionRuns: Map<string, Set<string>>
  perRun: Map<string, { workers: WorkerRow[]; tasks: Task[]; mail: Message[] }>
  /** Dispatch id → where a chat Lead's Worker runs, from that chat's own list. */
  places: Map<string, Place>
  /** Terminal handle → its tab and pane. */
  terminals: Map<string, Place>
  repos: readonly { id: string; displayName: string }[]
}

export type Link = { coordinator: string }

export type FeedState = {
  prior: Readonly<Record<string, WorkItem>>
  resolved: Readonly<Record<string, number>>
  /** Questions answered from this window, until the host's mail shows the answer. */
  answered: ReadonlySet<string>
}

export type Built = {
  items: WorkItem[]
  links: Map<string, Link>
  reopened: string[]
  /** Runs seen for the first time under a Lead, to remember in its record. */
  claimed: { owner: OwnerKey; run: string }[]
}

// Orca writes both SQLite ("2026-12-16 12:09:49", UTC) and ISO times.
function time(at: string | null): number {
  const parsed = at ? Date.parse(at.includes('T') ? at : `${at.replace(' ', 'T')}Z`) : 0
  return Number.isNaN(parsed) ? 0 : parsed
}

export const identities = (lead: LeadRecord): string[] =>
  [lead.address, lead.terminal, ...lead.former].filter((id): id is string => Boolean(id))

// Archived Projects stay in: their Workers' history is still theirs.
export function coordinators(record: HomeRecord): Coordinator[] {
  const list: Coordinator[] = record.router ? [{ owner: 'router', lead: record.router }] : []
  for (const [name, rec] of Object.entries(record.projects)) {
    if (rec.workspaceId) {
      list.push({ owner: projectKey(name), lead: rec })
    }
  }
  return list
}

/** The Lead or Router whose Run this is, and the address replies go out from. */
export function ownerOfRun(
  run: Run,
  list: Coordinator[],
  sessionRuns: FeedRead['sessionRuns']
): { c: Coordinator; from: string; known: boolean } | null {
  for (const c of list) {
    for (const id of identities(c.lead)) {
      if (run.coordinator_handle === id || sessionRuns.get(id)?.has(run.id)) {
        return { c, from: id, known: c.lead.runs.includes(run.id) }
      }
    }
  }
  const c = list.find((x) => x.lead.runs.includes(run.id))
  return c ? { c, from: c.lead.terminal ?? c.lead.address ?? '', known: true } : null
}

// Literal keys, so the catalog extractor sees each one.
const REASONS: readonly [string, () => string][] = [
  ['approval', () => translate('passero.homeBackend.reason.approval', 'Waiting for your approval')],
  ['guidance', () => translate('passero.homeBackend.reason.guidance', 'Needs your guidance')],
  ['input', () => translate('passero.homeBackend.reason.input', 'Asked you a question')],
  ['interruption', () => translate('passero.homeBackend.reason.interruption', 'Was interrupted')],
  [
    'unverifiable',
    () => translate('passero.homeBackend.reason.unverifiable', 'Cannot tell whether it still runs')
  ]
]

/** Where the Worker stands, and why it needs the user when no question card says so. */
function stateOf(w: WorkerRow, inputHandled: boolean): { status: ItemStatus; reason: string } {
  const categories = (w.projection?.attention.categories ?? []).filter(
    (c) => !(inputHandled && c === 'input')
  )
  const hit = REASONS.find(([category]) => categories.includes(category))
  if (hit) {
    const reason = hit[1]()
    const detail = w.projection?.stage.detail
    return {
      status: 'decide',
      reason: detail
        ? translate('passero.homeBackend.reason.withDetail', '{{reason}}: {{detail}}', {
            reason,
            detail
          })
        : reason
    }
  }
  const outcome = w.projection?.outcome ?? w.workerState
  if (/fail|stop|abandon|unexpected|unknown/.test(outcome)) {
    return { status: 'decide', reason: '' }
  }
  if (/succeed|finished/.test(outcome)) {
    return { status: 'review', reason: '' }
  }
  return { status: 'run', reason: '' }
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
  c: Coordinator,
  w: WorkerRow,
  task: Task | undefined,
  mail: Message[],
  read: FeedRead,
  state: FeedState
): { item: WorkItem; reopened: boolean } {
  const handles = new Set([`dispatch:${w.dispatchId}`])
  if (w.agentTerminalHandle) {
    handles.add(w.agentTerminalHandle)
  }
  const ownMail = mail.filter((m) => handles.has(m.from_handle) || handles.has(m.to_handle))
  const replied = new Set(
    mail.flatMap((m) => (m.thread_id && m.thread_id !== m.id ? [m.thread_id] : []))
  )
  const questions = ownMail.filter((m) => m.type === 'question' && handles.has(m.from_handle))
  const waiting = w.projection?.attention.categories.includes('input') ?? false
  // The question the Worker waits on: its newest one nobody has answered.
  const pending = waiting
    ? questions.findLast((q) => !replied.has(q.id) && !state.answered.has(q.id))
    : undefined
  const prior = state.prior[w.dispatchId]
  const priorAsk = pending && prior?.ask?.id === pending.id ? prior.ask : undefined
  const sending = Boolean(pending && priorAsk && priorAsk.picked !== null)
  const open = Boolean(pending) && !sending
  const inputHandled = sending || questions.some((q) => state.answered.has(q.id))
  const { status: now, reason } = open
    ? { status: 'decide' as const, reason: '' }
    : stateOf(w, inputHandled)
  const eventAt = Math.max(
    time(task?.created_at ?? null),
    time(task?.completed_at ?? null),
    ...ownMail.map((m) => time(m.created_at))
  )
  const resolvedAt = state.resolved[w.dispatchId]
  // A question still open, or anything that happened after the user resolved it, brings it back.
  const reopened = resolvedAt !== undefined && (open || eventAt > resolvedAt)
  const status: ItemStatus = resolvedAt !== undefined && !reopened ? 'done' : now
  let ask: Ask | null
  if (pending && priorAsk?.picked != null) {
    ask = priorAsk
  } else if (pending) {
    ask = { ...parseAsk(pending.body, optionsOf(pending.payload)), id: pending.id }
  } else {
    ask = prior?.ask && (prior.ask.picked !== null || status === 'done') ? prior.ask : null
  }
  const report = ownMail.findLast((m) => m.type === 'worker_done')
  const handle = w.agentTerminalHandle
  const place = read.places.get(w.dispatchId)
  const terminal = handle ? read.terminals.get(handle) : undefined
  const worktreeId = w.resource?.worktreeId ?? place?.worktreeId
  return {
    reopened,
    item: {
      id: w.dispatchId,
      owner: c.owner,
      kind: 'worker',
      title: task?.task_title || task?.spec.split('\n')[0] || w.taskId,
      summary: reason || report?.body || task?.result || w.projection?.stage.detail || '',
      origin: task?.spec ?? '',
      status,
      updatedAt: eventAt,
      unread: prior ? prior.unread || (prior.status !== status && status !== 'run') : false,
      repo: read.repos.find((r) => worktreeId?.startsWith(`${r.id}::`))?.displayName ?? null,
      host: w.projection?.host.kind === 'remote' ? w.projection.host.id : '',
      agent: w.projection?.provider?.id ?? c.lead.launch.agent,
      model: w.projection?.provider?.model ?? null,
      effort: null,
      surface: handle?.startsWith('term_') ? 'terminal' : 'chat',
      todo: [],
      messages: [],
      ask,
      file: null,
      session: worktreeId
        ? {
            worktreeId,
            tabId: terminal?.tabId ?? null,
            hostId: null,
            paneKey: place?.paneKey ?? terminal?.paneKey ?? null,
            chatSessionId: place?.chatSessionId ?? parseOrcaSessionAddress(handle)
          }
        : null
    }
  }
}

export function buildItems(read: FeedRead, state: FeedState): Built {
  const items: WorkItem[] = []
  const built = new Map<string, Link>()
  const reopened: string[] = []
  const claimed: Built['claimed'] = []
  for (const run of read.runs) {
    const owner = ownerOfRun(run, read.coordinators, read.sessionRuns)
    const data = read.perRun.get(run.id)
    if (!owner || !data) {
      continue
    }
    if (!owner.known) {
      claimed.push({ owner: owner.c.owner, run: run.id })
    }
    const byTask = new Map(data.tasks.map((t) => [t.id, t]))
    const mail = data.mail.toSorted((a, b) => a.sequence - b.sequence)
    for (const w of data.workers) {
      const made = itemOf(owner.c, w, byTask.get(w.taskId), mail, read, state)
      items.push(made.item)
      built.set(w.dispatchId, { coordinator: owner.from })
      if (made.reopened) {
        reopened.push(w.dispatchId)
      }
    }
  }
  return { items, links: built, reopened, claimed }
}
