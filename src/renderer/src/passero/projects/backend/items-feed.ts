import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { subscribeAppStoreKeys } from '@/store/use-app-store-keys'
import { projectIdOf, type Ask, type OwnerKey, type WorkItem } from '../model'
import { useHomeStore } from '../store'
import { askKey, feedbackActions } from '../home-feedback'
import { answerText } from './ask-format'
import { withMoved, withResolved, withRuns, type Resolved } from './home-record'
import { currentHomePath, currentRecord, updateRecord } from './home-state'
import { listTerminals, rpc } from './lead-launch'
import { syncLeads } from './project-leads'
import { adoptProjects } from './home-projects'
import { buildItems, type Link } from './items-build'
import { coordinators, places, questionsOf, readWorkers } from './host-workers'

const LIVE_MS = 3000
const IDLE_MS = 30_000

let links = new Map<string, Link>()
/** Questions whose answer this window is sending now. */
const sending = new Set<string>()
/** Resolves sent but not yet saved, so the item stays resolved meanwhile. */
const resolving = new Map<string, Resolved>()
/** Dispatch id → the number of the user's latest resolve or reopen; an older one's late result loses. */
const intents = new Map<string, number>()
let intentCount = 0
let applying = false
let generation = 0

// Read only to notice a Lead's tab opening or closing in a Home workspace.
const SEAM_HOME_TAB_FIELDS = ['unifiedTabsByWorktree'] as const

function markResolved(id: string, mark: Resolved | null): Promise<void> {
  return updateRecord((r) => withResolved(r, id, mark))
}

/** Reads every Lead's Workers; only the newest of overlapping refreshes writes, and none after the feed stops. */
export async function refreshItems(): Promise<void> {
  const mine = ++generation
  const home = currentHomePath()
  if (!home) {
    return
  }
  const before = currentRecord()
  const rows = await listTerminals().catch(() => null)
  if (rows) {
    await syncLeads(rows, before)
  }
  await adoptProjects(home).catch((error: unknown) =>
    console.warn('[passero] Projects not adopted:', error)
  )
  const list = coordinators(currentRecord())
  if (list.length === 0) {
    return
  }
  const read = await readWorkers(list)
  const questions = await questionsOf(read.owned.map((o) => o.worker))
  if (mine !== generation || home !== currentHomePath()) {
    return
  }
  const record = currentRecord()
  const built = buildItems({
    workers: read.owned,
    questions,
    terminals: places(rows ?? []),
    repos: useAppStore.getState().repos,
    record: { ...record, resolved: { ...record.resolved, ...Object.fromEntries(resolving) } },
    prior: useHomeStore.getState().items,
    sending
  })
  links = built.links
  const owners = new Set<OwnerKey>([
    ...list.map((c) => c.owner),
    ...built.items.map((i) => i.owner)
  ])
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
  const saved = (what: string) => (error: unknown) =>
    console.warn(`[passero] ${what} not saved:`, error)
  for (const id of built.reopened) {
    void markResolved(id, null).catch(saved('reopen'))
  }
  for (const [id, seen] of built.baselines) {
    const mark = record.resolved[id]
    if (mark) {
      void markResolved(id, { ...mark, seen }).catch(saved('resolve'))
    }
  }
  if (read.claimed.length) {
    void updateRecord((r) => withRuns(r, read.claimed)).catch(saved('Runs'))
  }
}

function working(): boolean {
  return Object.values(useHomeStore.getState().items).some(
    (i) => links.has(i.id) && (i.status === 'run' || i.status === 'decide')
  )
}

/** Replies to the card's own question, from the address that coordinates its Run; the Lead hears of it after. */
async function answer(id: string, item: WorkItem, ask: Ask & { id: string }): Promise<void> {
  const link = links.get(id)
  const body = answerText(ask)
  if (!link || !body) {
    throw new Error(translate('passero.homeBackend.noQuestion', 'This question is no longer open'))
  }
  await rpc('orchestration.reply', { id: ask.id, body, from: link.coordinator })
  void rpc('orchestration.send', {
    to: link.coordinator,
    subject: `用户替你回答了 Worker「${item.title}」：${body}`,
    body: `问题：${ask.question}\n答案：${body}`,
    type: 'status'
  }).catch((error: unknown) => console.warn('[passero] note to the Lead not sent:', error))
}

export function installItemsFeed(): () => void {
  let live = true
  let timer: ReturnType<typeof setTimeout> | null = null
  let due = 0
  // Terminal coordinators send no change notice, so the feed reads again: often while a Worker runs, seldom otherwise.
  // The card shows the answer sending, and on failure opens again with the words kept.
  const send = (id: string, item: WorkItem, ask: Ask): Promise<boolean> => {
    const askId = ask.id
    if (!askId) {
      return Promise.resolve(false)
    }
    const key = askKey({ id, ask })
    sending.add(askId)
    feedbackActions.answerSending(key)
    return answer(id, item, { ...ask, id: askId }).then(
      () => {
        sending.delete(askId)
        feedbackActions.answerSent(key)
        readSoon(0)
        return true
      },
      (error: unknown) => {
        sending.delete(askId)
        console.warn('[passero] answer not sent:', error)
        feedbackActions.answerFailed(id, askId)
        return false
      }
    )
  }
  // A read already due sooner stands, so a stream of triggers never puts reading off.
  const readSoon = (ms: number): void => {
    if (!live || (timer && due <= Date.now() + ms)) {
      return
    }
    if (timer) {
      clearTimeout(timer)
    }
    due = Date.now() + ms
    timer = setTimeout(() => {
      timer = null
      void refreshItems()
        .catch((error: unknown) => console.warn('[passero] items not read:', error))
        .finally(() => readSoon(working() ? LIVE_MS : IDLE_MS))
    }, ms)
  }
  // A resolve keeps what the user saw on clicking; a later reopen or resolve of the same Worker wins.
  const resolve = (id: string, before: WorkItem, item: WorkItem): void => {
    const intent = ++intentCount
    intents.set(id, intent)
    const open = before.ask?.picked === null ? before.ask : null
    const seen = links.get(id)?.seen ?? { question: open?.id ?? null, settledAt: null }
    const mark: Resolved = { at: Date.now(), seen }
    resolving.set(id, mark)
    // Resolving an open question answers it with "skipped", so the Worker is not left waiting.
    void (open ? send(id, item, { ...open, picked: 'own', ownAnswer: '' }) : Promise.resolve(true))
      .then((sent) => (sent && intents.get(id) === intent ? markResolved(id, mark) : undefined))
      .catch((error: unknown) => console.warn('[passero] resolve not saved:', error))
      .finally(() => {
        if (intents.get(id) === intent) {
          resolving.delete(id)
        }
      })
  }
  const reopen = (id: string): void => {
    intents.set(id, ++intentCount)
    resolving.delete(id)
    void markResolved(id, null).catch((error: unknown) =>
      console.warn('[passero] reopen not saved:', error)
    )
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
        resolve(id, before, item)
      }
      if (before.status === 'done' && item.status !== 'done') {
        reopen(id)
      }
      const to = projectIdOf(item.owner)
      if (before.owner !== item.owner && to) {
        void updateRecord((r) => withMoved(r, id, to)).catch((error: unknown) =>
          console.warn('[passero] move not saved:', error)
        )
      }
    }
  })
  readSoon(0)
  const stopNotices = window.api?.runtime?.onOrchestrationSessionWorkersChanged?.(() => readSoon(0))
  // A Lead's tab closing or opening shows on its page at once, not at the next slow read.
  let homeTabs = ''
  const stopTabs = subscribeAppStoreKeys(SEAM_HOME_TAB_FIELDS, () => {
    const tabs = useAppStore.getState().unifiedTabsByWorktree
    const now = coordinators(currentRecord())
      .map((c) => (tabs[c.lead.workspaceId] ?? []).map((t) => t.id).join())
      .join('|')
    if (now !== homeTabs) {
      homeTabs = now
      readSoon(300)
    }
  })
  return () => {
    live = false
    generation++
    if (timer) {
      clearTimeout(timer)
    }
    stopNotices?.()
    stopTabs()
    unsubscribe()
  }
}
