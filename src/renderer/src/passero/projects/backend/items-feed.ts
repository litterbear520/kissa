import { useAppStore } from '@/store'
import { projectKey, type ItemStatus, type OwnerKey, type WorkItem } from '../model'
import { useHomeStore } from '../store'
import { answerText, parseAsk } from './ask-format'
import { isRecord, type LeadRecord } from './home-record'
import { currentHomePath, currentRecord } from './home-state'
import { rpc } from './lead-launch'

type Run = {
  id: string
  coordinator_handle: string | null
  coordinator_orca_session_id?: string | null
}
type WorkerRow = {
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
type Task = {
  id: string
  task_title: string | null
  spec: string
  status: string
  result: string | null
  created_at: string
  completed_at: string | null
}
type Message = {
  id: string
  from_handle: string
  type: string
  subject: string
  body: string
  payload: string | null
  created_at: string
}
type Terminal = { handle: string; tabId: string }

type Coordinator = { owner: OwnerKey; lead: LeadRecord }

type Link = { coordinator: string; party: string | null; question: string | null }

const LIVE_MS = 3000
const IDLE_MS = 30_000

const links = new Map<string, Link>()
const answered = new Set<string>()
// Done for this window only: Orca keeps a confirmed mark for failed and stopped Workers, none for finished ones.
const resolvedHere = new Set<string>()
let applying = false

// Orca writes both SQLite ("2026-12-16 12:09:49", UTC) and ISO times.
function time(at: string | null): number {
  const parsed = at ? Date.parse(at.includes('T') ? at : `${at.replace(' ', 'T')}Z`) : 0
  return Number.isNaN(parsed) ? 0 : parsed
}

function coordinators(): Coordinator[] {
  const record = currentRecord()
  const list: Coordinator[] = record.router ? [{ owner: 'router', lead: record.router }] : []
  for (const [name, rec] of Object.entries(record.projects)) {
    if (rec.workspaceId) {
      list.push({ owner: projectKey(name), lead: rec })
    }
  }
  return list
}

function ownerOfRun(run: Run, list: Coordinator[]): Coordinator | null {
  const session = run.coordinator_orca_session_id
    ? `orca_session_id:${run.coordinator_orca_session_id}`
    : null
  return (
    list.find(
      (c) =>
        (run.coordinator_handle && c.lead.terminal === run.coordinator_handle) ||
        (session && c.lead.address === session)
    ) ?? null
  )
}

function statusOf(w: WorkerRow, asking: boolean): ItemStatus {
  const outcome = w.projection?.outcome ?? w.workerState
  if (asking || /fail|stop|abandon|unexpected/.test(outcome)) {
    return resolvedHere.has(w.dispatchId) ? 'done' : 'decide'
  }
  if (/succeed|complete/.test(outcome) || w.workerState === 'completed') {
    return resolvedHere.has(w.dispatchId) ? 'done' : 'review'
  }
  return 'run'
}

function repoOf(worktreeId: string | null | undefined): string | null {
  const repo = useAppStore.getState().repos.find((r) => worktreeId?.startsWith(`${r.id}::`))
  return repo?.displayName ?? null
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
  tabs: Map<string, string>,
  prior: WorkItem | undefined
): WorkItem {
  const fromWorker = mail.filter(
    (m) => m.from_handle === w.agentTerminalHandle || m.from_handle === `dispatch:${w.dispatchId}`
  )
  const latest = fromWorker.findLast((m) => m.type === 'question')
  const waiting = w.projection?.attention.categories.includes('input') ?? false
  const question = waiting && latest && !answered.has(latest.id) ? latest : undefined
  const report = fromWorker.findLast((m) => m.type === 'worker_done')
  const status = statusOf(w, Boolean(question))
  const ask = question ? parseAsk(question.body, optionsOf(question.payload)) : null
  links.set(w.dispatchId, {
    coordinator: c.lead.terminal ?? c.lead.address ?? '',
    party: c.lead.address?.startsWith('orca_session_id:') ? c.lead.address : null,
    question: question?.id ?? null
  })
  const handle = w.agentTerminalHandle
  return {
    id: w.dispatchId,
    owner: c.owner,
    kind: 'worker',
    title: task?.task_title || task?.spec.split('\n')[0] || w.taskId,
    summary: report?.body ?? task?.result ?? w.projection?.stage.detail ?? '',
    origin: task?.spec ?? '',
    status,
    updatedAt: Math.max(time(task?.completed_at ?? null), time(task?.created_at ?? null)),
    unread: prior ? prior.unread || (prior.status !== status && status !== 'run') : false,
    repo: repoOf(w.resource?.worktreeId),
    host: w.projection?.host.kind === 'remote' ? w.projection.host.id : '',
    agent: w.projection?.provider?.id ?? c.lead.launch.agent,
    model: w.projection?.provider?.model ?? null,
    effort: null,
    surface: handle?.startsWith('term_') ? 'terminal' : 'chat',
    todo: [],
    messages: [],
    // A pick the user made stays shown while its answer travels.
    ask: ask ?? (prior?.ask?.picked != null ? prior.ask : null),
    file: null,
    session: w.resource?.worktreeId
      ? {
          worktreeId: w.resource.worktreeId,
          tabId: (handle && tabs.get(handle)) ?? null,
          hostId: null
        }
      : null
  }
}

export async function refreshItems(): Promise<void> {
  const list = coordinators()
  if (!currentHomePath() || list.length === 0) {
    return
  }
  const [runs, terminals] = await Promise.all([
    rpc<{ runs: Run[] }>('orchestration.runList', {}),
    rpc<{ terminals: Terminal[] }>('terminal.list', { includePreview: false })
  ])
  const tabs = new Map(terminals.terminals.map((t) => [t.handle, t.tabId]))
  const prior = useHomeStore.getState().items
  const items: WorkItem[] = []
  for (const run of runs.runs) {
    const c = ownerOfRun(run, list)
    if (!c) {
      continue
    }
    const [workers, tasks, inbox] = await Promise.all([
      rpc<{ workers: WorkerRow[] }>('orchestration.workerList', { run: run.id }),
      rpc<{ tasks: Task[] }>('orchestration.taskList', { run: run.id }),
      rpc<{ messages: Message[] }>('orchestration.inbox', { run: run.id, limit: 200 })
    ])
    const byTask = new Map(tasks.tasks.map((t) => [t.id, t]))
    const mail = inbox.messages.toSorted((a, b) => time(a.created_at) - time(b.created_at))
    for (const w of workers.workers) {
      items.push(itemOf(c, w, byTask.get(w.taskId), mail, tabs, prior[w.dispatchId]))
    }
  }
  const owners = new Set(list.map((c) => c.owner))
  applying = true
  try {
    useHomeStore.setState((s) => {
      const next = Object.fromEntries(
        Object.entries(s.items).filter(([, i]) => !owners.has(i.owner))
      )
      const workers = { ...s.workers }
      for (const owner of owners) {
        workers[owner] = []
      }
      for (const item of items) {
        next[item.id] = item
        workers[item.owner] = [...(workers[item.owner] ?? []), item.id]
      }
      return { items: next, workers }
    })
  } finally {
    applying = false
  }
}

function working(): boolean {
  return Object.values(useHomeStore.getState().items).some(
    (i) => links.has(i.id) && (i.status === 'run' || i.status === 'decide')
  )
}

async function answer(id: string, item: WorkItem): Promise<void> {
  const link = links.get(id)
  const body = item.ask ? answerText(item.ask) : null
  if (!link?.question || !body) {
    return
  }
  await rpc('orchestration.reply', { id: link.question, body, from: link.coordinator })
  answered.add(link.question)
  await rpc('orchestration.send', {
    to: link.coordinator,
    subject: `用户替你回答了 Worker「${item.title}」：${body}`,
    body: `问题：${item.ask?.question ?? ''}\n答案：${body}`,
    type: 'status'
  }).catch((error: unknown) => console.warn('[passero] note to the Lead not sent:', error))
}

type DockRow = { dispatchId: string; settlement: string | null }

// Orca keeps a confirmed mark only for a chat coordinator's failed or stopped Workers.
async function confirm(id: string, done: boolean): Promise<void> {
  if (done) {
    resolvedHere.add(id)
  } else {
    resolvedHere.delete(id)
  }
  const party = links.get(id)?.party
  if (!party) {
    return
  }
  const dock = await rpc<{ rows: DockRow[] }>('orchestration.workerDockRead', {
    party,
    includeRows: true
  })
  const settlement = dock.rows.find((r) => r.dispatchId === id)?.settlement
  if (settlement) {
    await rpc('orchestration.workerDockAcknowledge', {
      party,
      settlements: [{ dispatchId: id, settlement }],
      acknowledged: done
    })
  }
}

// The page acts through homeActions; this turns a pick into a reply and resolve or reopen into Orca's mark.
export function installItemsFeed(): () => void {
  const unsubscribe = useHomeStore.subscribe((s, prev) => {
    if (applying || s.items === prev.items) {
      return
    }
    for (const [id, item] of Object.entries(s.items)) {
      const before = prev.items[id]
      if (!before || !links.has(id)) {
        continue
      }
      if (before.ask?.picked === null && item.ask?.picked != null) {
        void answer(id, item).then(refreshItems, (error: unknown) =>
          console.warn('[passero] answer not sent:', error)
        )
      }
      if ((before.status === 'done') !== (item.status === 'done')) {
        void confirm(id, item.status === 'done').catch((error: unknown) =>
          console.warn('[passero] confirm not saved:', error)
        )
      }
    }
  })
  // Terminal coordinators send no change notice, so the feed reads again: often while a Worker runs, seldom otherwise.
  let timer: ReturnType<typeof setTimeout> | null = null
  const readSoon = (ms: number): void => {
    if (timer) {
      clearTimeout(timer)
    }
    timer = setTimeout(() => {
      timer = null
      void refreshItems()
        .catch((error: unknown) => console.warn('[passero] items not read:', error))
        .finally(() => readSoon(working() ? LIVE_MS : IDLE_MS))
    }, ms)
  }
  readSoon(0)
  const stopNotices = window.api?.runtime?.onOrchestrationSessionWorkersChanged?.(() => readSoon(0))
  return () => {
    if (timer) {
      clearTimeout(timer)
    }
    stopNotices?.()
    unsubscribe()
  }
}
