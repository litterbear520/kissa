// .passero/state.json holds only what the Home repo's files cannot show, such as how to reach each Lead.
import type { GlyphIcon, LaunchConfig, ProjectGlyph, Surface } from '../model'

export type LeadRecord = {
  workspaceId: string
  launch: LaunchConfig
  /** What the Router passes to `orca orchestration send --to`. */
  address: string | null
  terminal: string | null
  tabId: string | null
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
  /** Dispatch ids of the Workers the user marked 已解决. */
  resolved: string[]
}

export const EMPTY_RECORD: HomeRecord = { version: 1, router: null, projects: {}, resolved: [] }

/** Marks one Worker resolved or not; marking it the same way twice leaves the record as it was. */
export function withResolved(
  record: HomeRecord,
  dispatchId: string,
  resolved: boolean
): HomeRecord {
  const has = record.resolved.includes(dispatchId)
  if (has === resolved) {
    return record
  }
  return {
    ...record,
    resolved: resolved
      ? [...record.resolved, dispatchId]
      : record.resolved.filter((id) => id !== dispatchId)
  }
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
    tabId: str(o.tabId)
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
      tabId: null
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
    resolved: Array.isArray(o.resolved)
      ? [...new Set(o.resolved.filter((id): id is string => typeof id === 'string' && id !== ''))]
      : []
  }
}

export function serializeHomeRecord(record: HomeRecord): string {
  return `${JSON.stringify(record, null, 2)}\n`
}
