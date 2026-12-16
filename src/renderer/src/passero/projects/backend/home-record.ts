import { parseOrcaSessionAddress } from '../../../../../shared/agent-session/identity/orca-session-address'
import type { GlyphIcon, LaunchConfig, ProjectGlyph, Surface } from '../model'

/** Where a running Lead is, as the host names it: a terminal by its handle and pane (Orca issues the
 *  handle again after a restart, the pane key stays), or a chat by its Orca session id. */
export type LeadAt =
  | { kind: 'terminal'; handle: string; pane: string | null }
  | { kind: 'chat'; session: string }

export type LeadRecord = {
  workspaceId: string
  launch: LaunchConfig
  /** Null while it does not run. */
  at: LeadAt | null
  /** Where the Router and Workers mail it; null while it does not run. */
  address: string | null
  /** The Runs it coordinated; Orca forgets a Run's coordinator once that terminal closes. */
  runs: string[]
}

export type ProjectRecord = LeadRecord & {
  glyph: ProjectGlyph
  worker: LaunchConfig
  pinned: boolean
  archived: boolean
  createdAt: number
}

/** What the user had seen of a Worker when resolving it: its open question and when it settled. */
export type Seen = { question: string | null; settledAt: number | null }

/** `seen` is null for a mark from an older Passero; the first read fills it in. */
export type Resolved = { at: number; seen: Seen | null }

export type HomeRecord = {
  version: 1
  router: (LeadRecord & { worker: LaunchConfig }) | null
  projects: Record<string, ProjectRecord>
  /** Dispatch id → when the user resolved it and what it showed then. */
  resolved: Record<string, Resolved>
  /** Dispatch id → the Project the user moved it to; answers still go out from its real Lead. */
  moved: Record<string, string>
}

export const EMPTY_RECORD: HomeRecord = {
  version: 1,
  router: null,
  projects: {},
  resolved: {},
  moved: {}
}

/** A newer question or a new settlement brings a resolved Worker back. */
export function reopens(seen: Seen, now: Seen): boolean {
  return (
    (now.question !== null && now.question !== seen.question) ||
    (now.settledAt !== null && now.settledAt !== seen.settledAt)
  )
}

/** `mark` null takes the mark away. */
export function withResolved(
  record: HomeRecord,
  dispatchId: string,
  mark: Resolved | null
): HomeRecord {
  const before = record.resolved[dispatchId] ?? null
  if (JSON.stringify(before) === JSON.stringify(mark)) {
    return record
  }
  const { [dispatchId]: _gone, ...rest } = record.resolved
  return { ...record, resolved: mark === null ? rest : { ...rest, [dispatchId]: mark } }
}

export function withMoved(record: HomeRecord, dispatchId: string, project: string): HomeRecord {
  return record.moved[dispatchId] === project
    ? record
    : { ...record, moved: { ...record.moved, [dispatchId]: project } }
}

/** Runs first seen under a Lead, remembered with it. */
export function withRuns(
  record: HomeRecord,
  claimed: readonly { project: string | null; run: string }[]
): HomeRecord {
  let next = record
  for (const { project, run } of claimed) {
    const lead = project === null ? next.router : next.projects[project]
    if (!lead || lead.runs.includes(run)) {
      continue
    }
    next =
      project === null
        ? { ...next, router: next.router && { ...next.router, runs: [...next.router.runs, run] } }
        : {
            ...next,
            projects: {
              ...next.projects,
              [project]: { ...next.projects[project], runs: [...next.projects[project].runs, run] }
            }
          }
  }
  return next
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
const num = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null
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

// The first format kept a `terminal` handle, or a chat's session in `address`, and a renderer tab id.
function leadAtOf(o: Record<string, unknown>): LeadAt | null {
  const at = obj(o.at)
  if (!at) {
    const handle = str(o.terminal)
    const session = parseOrcaSessionAddress(str(o.address))
    return handle
      ? { kind: 'terminal', handle, pane: null }
      : session
        ? { kind: 'chat', session }
        : null
  }
  const handle = str(at.handle)
  const session = str(at.session)
  if (at.kind === 'terminal' && handle) {
    return { kind: 'terminal', handle, pane: str(at.pane) }
  }
  return at.kind === 'chat' && session ? { kind: 'chat', session } : null
}

function leadOf(v: unknown, fallback: LaunchConfig): LeadRecord | null {
  const o = obj(v)
  const workspaceId = str(o?.workspaceId)
  if (!o || !workspaceId) {
    return null
  }
  const at = leadAtOf(o)
  return {
    workspaceId,
    launch: launchOf(o.launch, fallback),
    at,
    address: at ? str(o.address) : null,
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
      at: null,
      address: null,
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
    resolved: resolvedOf(o.resolved),
    moved: Object.fromEntries(
      Object.entries(obj(o.moved) ?? {}).flatMap(([id, to]) =>
        id && str(to) ? [[id, str(to)!] as const] : []
      )
    )
  }
}

function seenOf(v: unknown): Seen | null {
  const o = obj(v)
  return o ? { question: str(o.question), settledAt: num(o.settledAt) } : null
}

// An id-only list (the first format) and epoch numbers (the second) get what they saw from the next read.
function resolvedOf(v: unknown): Record<string, Resolved> {
  if (Array.isArray(v)) {
    return Object.fromEntries(strings(v).map((id) => [id, { at: 0, seen: null }]))
  }
  return Object.fromEntries(
    Object.entries(obj(v) ?? {}).flatMap(([id, mark]): [string, Resolved][] => {
      if (!id) {
        return []
      }
      const at = num(mark)
      if (at !== null) {
        return [[id, { at, seen: null }]]
      }
      const o = obj(mark)
      const when = num(o?.at)
      return o && when !== null ? [[id, { at: when, seen: seenOf(o.seen) }]] : []
    })
  )
}

export function serializeHomeRecord(record: HomeRecord): string {
  return `${JSON.stringify(record, null, 2)}\n`
}
