// Passero's own notes kept in the Home repo at .passero/state.json (git-ignored): only what the repo's files do
// not show, such as where each Lead runs and how to reach it. Every device that talks to this host reads the same file.
import type { GlyphIcon, LaunchConfig, ProjectGlyph, Surface } from '../model'

export type LeadRecord = {
  /** The folder workspace the agent runs in (Orca's `folder:<id>` worktree id). */
  workspaceId: string
  launch: LaunchConfig
  /** Where `orca orchestration send --to` reaches the agent: its chat's orca_session_id address or its terminal handle. */
  address: string | null
  /** The terminal handle when the agent runs in a terminal; Runs it starts are coordinated from it. */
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
  /** Keyed by the Project's folder name under projects/. */
  projects: Record<string, ProjectRecord>
}

export const EMPTY_RECORD: HomeRecord = { version: 1, router: null, projects: {} }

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

const obj = (v: unknown): Record<string, unknown> | null =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null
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

/** Reads state.json as written by any Passero version; anything unreadable starts empty rather than failing. */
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
    projects
  }
}

export function serializeHomeRecord(record: HomeRecord): string {
  return `${JSON.stringify(record, null, 2)}\n`
}
