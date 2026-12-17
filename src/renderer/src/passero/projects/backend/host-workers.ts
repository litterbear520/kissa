import type { OrchestrationSessionWorkersResult } from '../../../../../shared/orchestration-session-workers'
import { projectKey, type OwnerKey } from '../model'
import type { HomeRecord, LeadRecord } from './home-record'
import { paneOf, rpc, type TerminalRow } from './lead-launch'
import {
  fromFleetWorker,
  fromSessionWorker,
  type HostWorker,
  type Owned,
  type Question,
  type Run,
  type Task,
  type WorkerRow
} from './items-build'

export type Coordinator = { owner: OwnerKey; project: string | null; lead: LeadRecord }

type Message = {
  id: string
  from_handle: string
  type: string
  body: string
  payload: string | null
  thread_id: string | null
  sequence: number
}

// A Run's mail is read only for a question the host says is open, and further back until it is found.
const MAIL_LIMITS = [200, 2000, 20_000]

// Archived Projects stay in: their Workers' history is still theirs.
export function coordinators(record: HomeRecord): Coordinator[] {
  const list: Coordinator[] = record.router
    ? [{ owner: 'router', project: null, lead: record.router }]
    : []
  for (const [name, rec] of Object.entries(record.projects)) {
    // A Lead that does not run and never coordinated a Run has no Workers to read.
    if (rec.workspaceId && (rec.at || rec.runs.length > 0)) {
      list.push({ owner: projectKey(name), project: name, lead: rec })
    }
  }
  return list
}

/** The names Runs and mail know the Lead by: its terminal handle and its address. */
function identities(lead: LeadRecord): string[] {
  return [lead.at?.kind === 'terminal' ? lead.at.handle : null, lead.address].filter(
    (id): id is string => Boolean(id)
  )
}

/** The Lead or Router whose Run this is, and the address answers go out from. */
function ownerOfRun(run: Run, list: Coordinator[]): { c: Coordinator; from: string } | null {
  for (const c of list) {
    if (run.coordinator_handle && identities(c.lead).includes(run.coordinator_handle)) {
      return { c, from: run.coordinator_handle }
    }
  }
  const c = list.find((x) => x.lead.runs.includes(run.id))
  return c ? { c, from: run.coordinator_handle ?? identities(c.lead)[0] ?? '' } : null
}

export type WorkersRead = { owned: Owned[]; claimed: { project: string | null; run: string }[] }

/** Each Lead's Workers as the host projects them: a chat Lead's own list, else its Runs' lists. */
export async function readWorkers(list: Coordinator[]): Promise<WorkersRead> {
  const owned: Owned[] = []
  const claimed: WorkersRead['claimed'] = []
  const claim = (c: Coordinator, run: string) => {
    if (!c.lead.runs.includes(run) && !claimed.some((x) => x.run === run)) {
      claimed.push({ project: c.project, run })
    }
  }
  const [runs, sessions] = await Promise.all([
    rpc<{ runs: Run[] }>('orchestration.runList', {}),
    Promise.all(
      list.map(async (c) => {
        const session = c.lead.at?.kind === 'chat' ? c.lead.at.session : null
        const read = session
          ? await rpc<OrchestrationSessionWorkersResult>('orchestration.sessionWorkers', {
              session
            }).catch(() => ({ workers: [] }))
          : { workers: [] }
        return read.workers.map(fromSessionWorker)
      })
    )
  ])
  const covered = new Set<string>()
  list.forEach((c, i) => {
    for (const worker of sessions[i] ?? []) {
      owned.push({ owner: c.owner, from: c.lead.address ?? '', agent: c.lead.launch.agent, worker })
      covered.add(worker.runId)
      claim(c, worker.runId)
    }
  })
  const fleets = await Promise.all(
    runs.runs.flatMap((run) => {
      const hit = covered.has(run.id) ? null : ownerOfRun(run, list)
      if (!hit) {
        return []
      }
      claim(hit.c, run.id)
      return [
        Promise.all([
          rpc<{ workers: WorkerRow[] }>('orchestration.workerList', { run: run.id }),
          rpc<{ tasks: Task[] }>('orchestration.taskList', { run: run.id })
        ]).then(([workers, tasks]) => {
          const byTask = new Map(tasks.tasks.map((t) => [t.id, t]))
          return workers.workers.map((w): Owned => ({
            owner: hit.c.owner,
            from: hit.from,
            agent: hit.c.lead.launch.agent,
            worker: fromFleetWorker(w, byTask.get(w.taskId))
          }))
        })
      ]
    })
  )
  return { owned: [...owned, ...fleets.flat()], claimed }
}

/** The open question of each Worker the host says waits on one: its newest question nobody answered. */
export async function questionsOf(workers: readonly HostWorker[]): Promise<Map<string, Question>> {
  const found = new Map<string, Question>()
  const byRun = new Map<string, HostWorker[]>()
  // An approval waits in Orca's decision gates, not in mail; only a question has a message to find.
  const asks = (w: HostWorker) =>
    w.pendingQuestion && (w.reasons.length === 0 || w.reasons.includes('input'))
  for (const w of workers.filter(asks)) {
    byRun.set(w.runId, [...(byRun.get(w.runId) ?? []), w])
  }
  await Promise.all(
    [...byRun].map(async ([run, waiting]) => {
      for (const limit of MAIL_LIMITS) {
        const read = await rpc<{ messages: Message[] }>('orchestration.inbox', { run, limit })
        const mail = read.messages.toSorted((a, b) => a.sequence - b.sequence)
        const replied = new Set(
          mail.flatMap((m) => (m.thread_id && m.thread_id !== m.id ? [m.thread_id] : []))
        )
        for (const w of waiting) {
          const handles = new Set([`dispatch:${w.dispatchId}`, w.address])
          const asked = mail.filter((m) => m.type === 'question' && handles.has(m.from_handle))
          // The host says one is open; a coordinator's hold or Orca's "decide it yourself" note is threaded
          // under it too, so when every question looks replied to, the newest one is the open one.
          const q = asked.findLast((m) => !replied.has(m.id)) ?? asked.at(-1)
          if (q) {
            found.set(w.dispatchId, { id: q.id, body: q.body, payload: q.payload })
          }
        }
        if (waiting.every((w) => found.has(w.dispatchId)) || read.messages.length < limit) {
          return
        }
      }
    })
  )
  return found
}

export function places(
  rows: readonly TerminalRow[]
): Map<string, { tabId: string; paneKey: string | null }> {
  return new Map(rows.map((r) => [r.handle, { tabId: r.tabId, paneKey: paneOf(r) }]))
}
