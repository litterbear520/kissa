import type { GlyphIcon, LaunchConfig, OwnerKey, ProjectGlyph, Surface } from '../model'

export type LeadRecord = {
  workspaceId: string
  launch: LaunchConfig
  address: string | null
  terminal: string | null
  tabId: string | null
  /** Earlier Leads' addresses and terminals, so the Workers they started stay with this Project. */
  former: string[]
  /** The Runs its Leads coordinated; Orca forgets a Run's coordinator once that terminal closes. */
  runs: string[]
}

export type ProjectRecord = LeadRecord & {
  glyph: ProjectGlyph
  worker: LaunchConfig
  pinned: boolean
  archived: boolean
  createdAt: number
}

export type HomeRecord = {
  version: 1
  router: (LeadRecord & { worker: LaunchConfig }) | null
  projects: Record<string, ProjectRecord>
  /** Dispatch id → when the user resolved it (epoch ms); a later event of that Dispatch reopens it. */
  resolved: Record<string, number>
}

export const EMPTY_RECORD: HomeRecord = { version: 1, router: null, projects: {}, resolved: {} }

/** `at` null takes the mark away. */
export function withResolved(
  record: HomeRecord,
  dispatchId: string,
  at: number | null
): HomeRecord {
  if ((record.resolved[dispatchId] ?? null) === at) {
    return record
  }
  const { [dispatchId]: _gone, ...rest } = record.resolved
  return { ...record, resolved: at === null ? rest : { ...rest, [dispatchId]: at } }
}

const FORMER_MAX = 50

export function withRuns(
  record: HomeRecord,
  claimed: readonly { owner: OwnerKey; run: string }[]
): HomeRecord {
  let next = record
  for (const { owner, run } of claimed) {
    const name = owner === 'router' ? null : owner.slice('project:'.length)
    const lead = name === null ? next.router : next.projects[name]
    if (!lead || lead.runs.includes(run)) {
      continue
    }
    next =
      name === null
        ? { ...next, router: next.router && { ...next.router, runs: [...next.router.runs, run] } }
        : {
            ...next,
            projects: {
              ...next.projects,
              [name]: { ...next.projects[name], runs: [...next.projects[name].runs, run] }
            }
          }
  }
  return next
}

/** The Lead now answers at `next`; the identities it answered at before stay in `former`. */
export function withLeadAt<T extends LeadRecord>(
  lead: T,
  next: Pick<LeadRecord, 'address' | 'terminal' | 'tabId'>
): T {
  const kept = new Set([next.address, next.terminal])
  const former = [...new Set([...lead.former, lead.address, lead.terminal])].filter(
    (v): v is string => Boolean(v) && !kept.has(v)
  )
  return { ...lead, ...next, former: former.slice(-FORMER_MAX) }
}

const ICONS: readonly GlyphIcon[] = [
  'wave',
  'bird',
  'rocket',
  'star',
  'layers',
  'feather',
  'coin',
  'box'
]

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

const obj = (v: unknown): Record<string, unknown> | null => (isRecord(v) ? v : null)
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)
const strings = (v: unknown): string[] =>
  Array.isArray(v)
    ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x !== ''))]
    : []

function launchOf(v: unknown, fallback: LaunchConfig): LaunchConfig {
  const o = obj(v)
  const surface: Surface = o?.surface === 'chat' ? 'chat' : 'terminal'
  return o && str(o.agent)
    ? { agent: str(o.agent)!, model: str(o.model), effort: str(o.effort), surface }
    : fallback
}

function leadOf(v: unknown, fallback: LaunchConfig): LeadRecord | null {
  const o = obj(v)
  const workspaceId = str(o?.workspaceId)
  if (!o || !workspaceId) {
    return null
  }
  return {
    workspaceId,
    launch: launchOf(o.launch, fallback),
    address: str(o.address),
    terminal: str(o.terminal),
    tabId: str(o.tabId),
    former: strings(o.former),
    runs: strings(o.runs)
  }
}

export const DEFAULT_LAUNCH: LaunchConfig = {
  agent: 'claude',
  model: null,
  effort: null,
  surface: 'terminal'
}

function glyphOf(v: unknown): ProjectGlyph {
  const o = obj(v)
  const icon = ICONS.find((i) => i === o?.icon) ?? 'box'
  return { icon, color: str(o?.color) ?? '#3fb6a8' }
}

export function parseHomeRecord(text: string | null): HomeRecord {
  let raw: unknown = null
  try {
    raw = text ? JSON.parse(text) : null
  } catch {
    raw = null
  }
  const o = obj(raw)
  if (!o) {
    return EMPTY_RECORD
  }
  const routerLead = leadOf(o.router, DEFAULT_LAUNCH)
  const projects: Record<string, ProjectRecord> = {}
  for (const [name, value] of Object.entries(obj(o.projects) ?? {})) {
    const p = obj(value)
    const lead = leadOf(value, DEFAULT_LAUNCH) ?? {
      workspaceId: '',
      launch: launchOf(p?.launch, DEFAULT_LAUNCH),
      address: null,
      terminal: null,
      tabId: null,
      former: [],
      runs: []
    }
    projects[name] = {
      ...lead,
      glyph: glyphOf(p?.glyph),
      worker: launchOf(p?.worker, DEFAULT_LAUNCH),
      pinned: p?.pinned === true,
      archived: p?.archived === true,
      createdAt: typeof p?.createdAt === 'number' ? p.createdAt : 0
    }
  }
  return {
    version: 1,
    router: routerLead
      ? { ...routerLead, worker: launchOf(obj(o.router)?.worker, DEFAULT_LAUNCH) }
      : null,
    projects,
    resolved: resolvedOf(o.resolved)
  }
}

// An id-only list (the first format) never reopens on its own.
function resolvedOf(v: unknown): Record<string, number> {
  const entries = Array.isArray(v)
    ? strings(v).map((id) => [id, Number.MAX_SAFE_INTEGER] as const)
    : Object.entries(obj(v) ?? {}).filter(
        (e): e is [string, number] => e[0] !== '' && typeof e[1] === 'number' && e[1] >= 0
      )
  return Object.fromEntries(entries)
}

export function serializeHomeRecord(record: HomeRecord): string {
  return `${JSON.stringify(record, null, 2)}\n`
}
