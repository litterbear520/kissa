import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { parseOrcaSessionAddress } from '../../../../../shared/agent-session/identity/orca-session-address'
import { makePaneKey } from '../../../../../shared/workspace-layout/stable-pane-id'
import type { Ask, WorkItem } from '../model'
import { useHomeStore } from '../store'
import { feedbackActions } from '../home-feedback'
import { answerText } from './ask-format'
import { withResolved, withRuns } from './home-record'
import { currentHomePath, currentRecord, updateRecord } from './home-state'
import { rpc } from './lead-launch'
import {
  buildItems,
  coordinators,
  identities,
  ownerOfRun,
  type Coordinator,
  type FeedRead,
  type Link,
  type Message,
  type Run,
  type Task,
  type WorkerRow
} from './items-build'

type SessionWorker = {
  dispatchId: string
  runId: string
  worktreeId: string | null
  paneKey: string | null
  chatSessionId: string | null
}
type Terminal = { handle: string; tabId: string; leafId: string }

const LIVE_MS = 3000
const IDLE_MS = 30_000

let links = new Map<string, Link>()
const answered = new Set<string>()
let applying = false
let generation = 0

async function sessionRunsOf(
  list: Coordinator[]
): Promise<Pick<FeedRead, 'sessionRuns' | 'places'>> {
  const sessions = [...new Set(list.flatMap((c) => identities(c.lead)))].flatMap((address) => {
    const session = parseOrcaSessionAddress(address)
    return session ? [[address, session] as const] : []
  })
  const read = await Promise.all(
    sessions.map(async ([address, session]) => {
      const result = await rpc<{ workers: SessionWorker[] }>('orchestration.sessionWorkers', {
        session
      }).catch(() => ({ workers: [] }))
      return [address, result.workers] as const
    })
  )
  return {
    sessionRuns: new Map(
      read.map(([address, rows]) => [address, new Set(rows.map((w) => w.runId))])
    ),
    places: new Map(read.flatMap(([, rows]) => rows.map((w) => [w.dispatchId, w] as const)))
  }
}

async function readFeed(list: Coordinator[]): Promise<FeedRead> {
  const [runs, terminals, { sessionRuns, places }] = await Promise.all([
    rpc<{ runs: Run[] }>('orchestration.runList', {}),
    rpc<{ terminals: Terminal[] }>('terminal.list', { includePreview: false }),
    sessionRunsOf(list)
  ])
  const mine = runs.runs.filter((run) => ownerOfRun(run, list, sessionRuns))
  const perRun = new Map(
    await Promise.all(
      mine.map(async (run) => {
        const [workers, tasks, inbox] = await Promise.all([
          rpc<{ workers: WorkerRow[] }>('orchestration.workerList', { run: run.id }),
          rpc<{ tasks: Task[] }>('orchestration.taskList', { run: run.id }),
          rpc<{ messages: Message[] }>('orchestration.inbox', { run: run.id, limit: 200 })
        ])
        return [
          run.id,
          { workers: workers.workers, tasks: tasks.tasks, mail: inbox.messages }
        ] as const
      })
    )
  )
  return {
    coordinators: list,
    runs: mine,
    sessionRuns,
    perRun,
    places,
    terminals: new Map(
      terminals.terminals.map((t) => [
        t.handle,
        { tabId: t.tabId, paneKey: makePaneKey(t.tabId, t.leafId) }
      ])
    ),
    repos: useAppStore.getState().repos
  }
}

function confirm(id: string, at: number | null): Promise<void> {
  return updateRecord((r) => withResolved(r, id, at))
}

/** Reads every Lead's Workers; only the newest of overlapping refreshes writes, and none after the feed stops. */
export async function refreshItems(): Promise<void> {
  const mine = ++generation
  const home = currentHomePath()
  const list = coordinators(currentRecord())
  if (!home || list.length === 0) {
    return
  }
  const read = await readFeed(list)
  if (mine !== generation || home !== currentHomePath()) {
    return
  }
  const built = buildItems(read, {
    prior: useHomeStore.getState().items,
    resolved: currentRecord().resolved,
    answered
  })
  const owners = new Set(list.map((c) => c.owner))
  links = built.links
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
      for (const item of built.items) {
        next[item.id] = item
        workers[item.owner] = [...(workers[item.owner] ?? []), item.id]
      }
      return { items: next, workers }
    })
  } finally {
    applying = false
  }
  for (const id of built.reopened) {
    void confirm(id, null).catch((error: unknown) =>
      console.warn('[passero] reopened mark not saved:', error)
    )
  }
  if (built.claimed.length) {
    void updateRecord((r) => withRuns(r, built.claimed)).catch((error: unknown) =>
      console.warn('[passero] Runs not remembered:', error)
    )
  }
}

function working(): boolean {
  return Object.values(useHomeStore.getState().items).some(
    (i) => links.has(i.id) && (i.status === 'run' || i.status === 'decide')
  )
}

/** Replies to the card's own question, from the address that coordinates its Run. */
async function answer(id: string, item: WorkItem, ask: Ask): Promise<void> {
  const link = links.get(id)
  const body = answerText(ask)
  if (!link || !ask.id || !body) {
    throw new Error(translate('passero.homeBackend.noQuestion', 'This question is no longer open'))
  }
  await rpc('orchestration.reply', { id: ask.id, body, from: link.coordinator })
  answered.add(ask.id)
  await rpc('orchestration.send', {
    to: link.coordinator,
    subject: `用户替你回答了 Worker「${item.title}」：${body}`,
    body: `问题：${ask.question}\n答案：${body}`,
    type: 'status'
  }).catch((error: unknown) => console.warn('[passero] note to the Lead not sent:', error))
}

export function installItemsFeed(): () => void {
  let live = true
  let timer: ReturnType<typeof setTimeout> | null = null
  // Terminal coordinators send no change notice, so the feed reads again: often while a Worker runs, seldom otherwise.
  // The card shows the answer sending, and on failure opens again with the words kept.
  const send = (id: string, item: WorkItem, ask: Ask): Promise<boolean> => {
    feedbackActions.answerSending(id)
    return answer(id, item, ask).then(
      () => {
        feedbackActions.answerSent(id)
        readSoon(0)
        return true
      },
      (error: unknown) => {
        console.warn('[passero] answer not sent:', error)
        feedbackActions.answerFailed(id)
        return false
      }
    )
  }
  const readSoon = (ms: number): void => {
    if (!live) {
      return
    }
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
  const unsubscribe = useHomeStore.subscribe((s, prev) => {
    if (applying || s.items === prev.items) {
      return
    }
    for (const [id, item] of Object.entries(s.items)) {
      const before = prev.items[id]
      if (!before || before === item || !links.has(id)) {
        continue
      }
      const ask = item.ask
      if (before.ask?.picked === null && ask && ask.picked !== null) {
        void send(id, item, ask)
      }
      if (before.status !== 'done' && item.status === 'done') {
        // Resolving an open question answers it with "skipped", so the Worker is not left waiting.
        const open = before.ask?.picked === null ? before.ask : null
        void (
          open ? send(id, item, { ...open, picked: 'own', ownAnswer: '' }) : Promise.resolve(true)
        )
          .then((sent) => (sent ? confirm(id, Date.now()) : undefined))
          .catch((error: unknown) => console.warn('[passero] resolve not saved:', error))
      }
      if (before.status === 'done' && item.status !== 'done') {
        void confirm(id, null).catch((error: unknown) =>
          console.warn('[passero] reopen not saved:', error)
        )
      }
    }
  })
  readSoon(0)
  const stopNotices = window.api?.runtime?.onOrchestrationSessionWorkersChanged?.(() => readSoon(0))
  return () => {
    live = false
    generation++
    if (timer) {
      clearTimeout(timer)
    }
    stopNotices?.()
    unsubscribe()
  }
}
