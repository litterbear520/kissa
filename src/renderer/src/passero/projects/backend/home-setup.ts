// The Home repo behind the Router and Project pages: setting it up, opening Projects, and reading it back into the
// page store. The repo's files are the source of truth; .passero/state.json adds only what they cannot show.
import { useAppStore } from '@/store'
import type { LaunchConfig, Project, ProjectGlyph, RouterConfig, SessionRef } from '../model'
import { homeActions, useHomeStore } from '../store'
import { editText, joinPath, listDir, makeDir, readText, writeIfMissing, writeText } from './home-fs'
import {
  DEFAULT_LAUNCH,
  EMPTY_RECORD,
  parseHomeRecord,
  serializeHomeRecord,
  type HomeRecord,
  type LeadRecord,
  type ProjectRecord
} from './home-record'
import {
  CLAUDE_POINTER,
  GOAL,
  INSTRUCTIONS,
  LEAD_ROLE,
  MEMORY_START,
  OTHER_REPOS,
  REPOS,
  ROUTER_ROLE,
  addSectionIfAbsent,
  homeAgentsFile,
  leadFirstPrompt,
  leadResumePrompt,
  leadRole,
  projectAgentsFile,
  readSection,
  repoNamesIn,
  repoPointerLines,
  routerAgentsFile,
  routerFirstPrompt,
  routerRole,
  upsertSection,
  type RepoPointer
} from './home-texts'
import {
  folderWorkspace,
  hasAgentTab,
  homeGroupId,
  launchLead,
  refreshAddress,
  stopLead
} from './lead-launch'

const HOME_PATH_KEY = 'passero.home.repoPath'

let homePath: string | null = null
let record: HomeRecord = EMPTY_RECORD
let saving: Promise<void> = Promise.resolve()

export function currentHomePath(): string | null {
  return homePath
}

export function currentRecord(): HomeRecord {
  return record
}

function savedHomePath(): string | null {
  try {
    return localStorage.getItem(HOME_PATH_KEY)
  } catch {
    return null
  }
}

function rememberHomePath(path: string): void {
  try {
    localStorage.setItem(HOME_PATH_KEY, path)
  } catch {
    // The path is re-asked on the Router page's empty state.
  }
}

const statePath = (home: string) => joinPath(home, '.passero', 'state.json')

/** Applies a change to the record and writes it; writes run one at a time in call order. */
function update(change: (r: HomeRecord) => HomeRecord): Promise<void> {
  record = change(record)
  const home = homePath
  const text = serializeHomeRecord(record)
  saving = saving.then(async () => {
    if (home) {
      await makeDir(joinPath(home, '.passero'))
      await writeText(statePath(home), text)
    }
  })
  return saving
}

function sessionOf(lead: LeadRecord | null): SessionRef | null {
  return lead?.workspaceId ? { worktreeId: lead.workspaceId, tabId: lead.tabId, hostId: null } : null
}

function localRepos(home: string): RepoPointer[] {
  return useAppStore
    .getState()
    .repos.filter((r) => !r.connectionId && r.path !== home && r.kind !== 'folder')
    .map((r) => ({ name: r.displayName, path: r.path, repoId: r.id }))
}

function pointersFor(names: string[]): RepoPointer[] {
  const repos = useAppStore.getState().repos
  return names.flatMap((key) => {
    const repo = repos.find((r) => r.id === key || r.displayName === key || r.path === key)
    return repo ? [{ name: repo.displayName, path: repo.path, repoId: repo.id }] : []
  })
}

async function registerRepo(path: string): Promise<void> {
  const store = useAppStore.getState()
  if (!store.repos.some((r) => r.path === path)) {
    const added = await window.api.repos.add({ path, kind: 'git' })
    if ('error' in added) {
      throw new Error(added.error)
    }
  }
  await store.fetchRepos({ runtimeEnvironmentId: null })
}

async function homeRepoPath(home: SetupHomeInput['home']): Promise<string> {
  if ('repoPath' in home) {
    await registerRepo(home.repoPath)
    return home.repoPath
  }
  const created = await window.api.repos.create({ ...home, kind: 'git' })
  if ('error' in created) {
    throw new Error(created.error)
  }
  await useAppStore.getState().fetchRepos({ runtimeEnvironmentId: null })
  return created.repo.path
}

async function writeHomeFiles(home: string, worker: LaunchConfig, repos: RepoPointer[]) {
  const agents = joinPath(home, 'AGENTS.md')
  if ((await readText(agents)) === null) {
    await writeText(agents, homeAgentsFile(repos))
  } else {
    await editText(agents, (t) =>
      addSectionIfAbsent(t, OTHER_REPOS, repoPointerLines(repos) || '（还没有）')
    )
  }
  await writeIfMissing(joinPath(home, 'CLAUDE.md'), CLAUDE_POINTER)
  await editText(joinPath(home, '.gitignore'), (t) =>
    t.split('\n').some((l) => l.trim() === '.passero/' || l.trim() === '.passero')
      ? t
      : `${t}${t && !t.endsWith('\n') ? '\n' : ''}.passero/\n`
  )
  const router = joinPath(home, 'router')
  await makeDir(joinPath(router, 'memory'))
  const routerAgents = joinPath(router, 'AGENTS.md')
  if ((await readText(routerAgents)) === null) {
    await writeText(routerAgents, routerAgentsFile(worker))
  } else {
    await editText(routerAgents, (t) => addSectionIfAbsent(t, ROUTER_ROLE, routerRole(worker)))
  }
  await writeIfMissing(joinPath(router, 'CLAUDE.md'), CLAUDE_POINTER)
  await writeIfMissing(joinPath(router, 'memory', 'MEMORY.md'), MEMORY_START)
  await makeDir(joinPath(home, 'projects'))
}

export type SetupHomeInput = {
  home: { repoPath: string } | { parentPath: string; name: string }
  /** The Router's agent, chosen once. */
  lead: LaunchConfig
  /** What the Router's own Workers run; defaults to the Router's agent in a terminal. */
  worker?: LaunchConfig
  /** Pointers for Home's AGENTS.md; defaults to every local repo Orca knows. */
  repos?: RepoPointer[]
}

/** Makes a repo the Home repo and starts the Router in its router/ folder. Running it again starts nothing twice. */
export async function setupHome(input: SetupHomeInput): Promise<void> {
  const home = await homeRepoPath(input.home)
  homePath = home
  rememberHomePath(home)
  record = parseHomeRecord(await readText(statePath(home)))
  const worker = input.worker ?? { ...input.lead, surface: 'terminal' }
  await writeHomeFiles(home, worker, input.repos ?? localRepos(home))
  const workspaceId = await folderWorkspace(
    await homeGroupId(home),
    joinPath(home, 'router'),
    'Router'
  )
  const known = record.router?.workspaceId === workspaceId ? record.router : null
  const running = known && hasAgentTab(workspaceId) ? await refreshAddress(known) : null
  const base = { workspaceId, launch: input.lead, worker }
  showRouter({ ...base, address: null, terminal: null, tabId: null })
  const lead = running
    ? { ...running, ...base }
    : { ...base, ...(await launchLead(workspaceId, input.lead, routerFirstPrompt())) }
  await update((r) => ({ ...r, router: lead }))
  showRouter(lead)
}

function showRouter(lead: LeadRecord & { worker: LaunchConfig }): void {
  const prior = useHomeStore.getState().router
  const router: RouterConfig = {
    lead: lead.launch,
    session: sessionOf(lead),
    channels: prior?.channels ?? [],
    automations: prior?.automations ?? [],
    views: prior?.views ?? ['report']
  }
  useHomeStore.setState({ router })
}

export type CreateProjectInput = {
  name: string
  glyph: ProjectGlyph
  goal: string
  instructions?: string
  /** Repo ids, names or paths, as Orca lists them. */
  repos: string[]
  lead: LaunchConfig
  worker: LaunchConfig
}

/** The folder name a Project gets under projects/; null when the name cannot be a folder. */
export function projectFolderName(name: string): string | null {
  const folder = name.trim()
  return folder && !/[/\\]/.test(folder) && !folder.startsWith('.') ? folder : null
}

function projectOf(name: string, rec: ProjectRecord, agents: string, extra: Partial<Project>): Project {
  return {
    id: name,
    name,
    glyph: rec.glyph,
    goal: readSection(agents, GOAL) ?? '',
    instructions: readSection(agents, INSTRUCTIONS) ?? '',
    repos: repoNamesIn(readSection(agents, REPOS)),
    hosts: [],
    lead: rec.launch,
    leadSession: sessionOf(rec),
    worker: rec.worker,
    automations: [],
    subscriptions: [],
    memory: [],
    files: [],
    pinned: rec.pinned,
    archived: rec.archived,
    unread: false,
    ...extra
  }
}

/** Opens a Project: its folder under projects/, its own workspace, and its Lead, which speaks first. */
export async function createProject(input: CreateProjectInput): Promise<string> {
  const home = homePath
  const name = projectFolderName(input.name)
  if (!home || !name) {
    throw new Error(home ? `“${input.name}” cannot be a folder name` : 'No Home repo yet')
  }
  const folder = joinPath(home, 'projects', name)
  const repos = pointersFor(input.repos)
  await makeDir(joinPath(folder, 'memory'))
  await makeDir(joinPath(folder, 'files'))
  const agentsPath = joinPath(folder, 'AGENTS.md')
  const text = { name, goal: input.goal, instructions: input.instructions ?? '', repos }
  if ((await readText(agentsPath)) === null) {
    await writeText(agentsPath, projectAgentsFile(text, input.worker))
  } else {
    await editText(agentsPath, (t) => upsertSection(t, LEAD_ROLE, leadRole(name, input.worker)))
  }
  await writeIfMissing(joinPath(folder, 'CLAUDE.md'), CLAUDE_POINTER)
  await writeIfMissing(joinPath(folder, 'memory', 'MEMORY.md'), MEMORY_START)
  const workspaceId = await folderWorkspace(await homeGroupId(home), folder, name)
  const rec: ProjectRecord = {
    workspaceId,
    launch: input.lead,
    address: null,
    terminal: null,
    tabId: null,
    glyph: input.glyph,
    worker: input.worker,
    pinned: false,
    archived: false,
    createdAt: Date.now()
  }
  const agents = (await readText(agentsPath)) ?? ''
  homeActions.addProject(projectOf(name, rec, agents, {}))
  const started = { ...rec, ...(await launchLead(workspaceId, input.lead, leadFirstPrompt(name))) }
  await update((r) => ({ ...r, projects: { ...r.projects, [name]: started } }))
  homeActions.updateProject(name, { leadSession: sessionOf(started) })
  return name
}

async function setLeadRunning(name: string, archived: boolean): Promise<void> {
  const rec = record.projects[name]
  if (!rec?.workspaceId || rec.archived === archived) {
    return
  }
  // Recorded before any await, so a second call for the same change finds it done.
  const stopped = { ...rec, archived, address: null, terminal: null, tabId: null }
  const saved = update((r) => ({ ...r, projects: { ...r.projects, [name]: stopped } }))
  if (archived) {
    stopLead(rec)
    return saved
  }
  const started = { ...stopped, ...(await launchLead(rec.workspaceId, rec.launch, leadResumePrompt(name))) }
  await update((r) => ({ ...r, projects: { ...r.projects, [name]: started } }))
  homeActions.updateProject(name, { leadSession: sessionOf(started) })
}

/** Archiving stops the Lead and keeps every file; reopening starts it again in the same folder. */
export function archiveProject(name: string): Promise<void> {
  homeActions.setArchived(name, true)
  return setLeadRunning(name, true)
}

export function reopenProject(name: string): Promise<void> {
  homeActions.setArchived(name, false)
  return setLeadRunning(name, false)
}

/** Keeps the record in step with what the page changes itself: pin, glyph, launch choices, archive. */
export function installHomeSync(): () => void {
  return useHomeStore.subscribe((s, prev) => {
    if (!homePath || s.projects === prev.projects) {
      return
    }
    for (const p of s.projects) {
      const rec = record.projects[p.id]
      if (!rec) {
        continue
      }
      if (p.archived !== rec.archived) {
        void setLeadRunning(p.id, p.archived)
      }
      if (
        p.pinned !== rec.pinned ||
        p.glyph !== rec.glyph ||
        p.lead !== rec.launch ||
        p.worker !== rec.worker
      ) {
        void update((r) => ({
          ...r,
          projects: {
            ...r.projects,
            [p.id]: { ...rec, pinned: p.pinned, glyph: p.glyph, launch: p.lead, worker: p.worker }
          }
        }))
      }
    }
  })
}

async function readProject(home: string, name: string, rec: ProjectRecord): Promise<Project> {
  const folder = joinPath(home, 'projects', name)
  const agents = (await readText(joinPath(folder, 'AGENTS.md'))) ?? ''
  const memory = ((await readText(joinPath(folder, 'memory', 'MEMORY.md'))) ?? '')
    .split('\n')
    .map((l) => /^\s*[-*]\s+(.+)$/.exec(l)?.[1]?.trim())
    .filter((l): l is string => Boolean(l))
  const files = (await listDir(joinPath(folder, 'files')))
    .filter((f) => !f.isDirectory && !f.name.startsWith('.'))
    .map((f) => ({ name: f.name, kind: f.name.split('.').pop() ?? '' }))
  return projectOf(name, rec, agents, { memory, files })
}

const blankProject = (): ProjectRecord => ({
  workspaceId: '',
  launch: DEFAULT_LAUNCH,
  address: null,
  terminal: null,
  tabId: null,
  glyph: { icon: 'box', color: '#3fb6a8' },
  worker: DEFAULT_LAUNCH,
  pinned: false,
  archived: false,
  createdAt: 0
})

/** Reads the Home repo this computer uses into the page store; false when none is set up yet. */
export async function loadHome(): Promise<boolean> {
  const home = savedHomePath()
  if (!home || (await readText(joinPath(home, 'AGENTS.md'))) === null) {
    return false
  }
  homePath = home
  record = parseHomeRecord(await readText(statePath(home)))
  const router = record.router ? await refreshAddress(record.router) : null
  const names = (await listDir(joinPath(home, 'projects')))
    .filter((e) => e.isDirectory && !e.name.startsWith('.'))
    .map((e) => e.name)
  const projects: Record<string, ProjectRecord> = {}
  for (const name of names) {
    const rec = record.projects[name] ?? blankProject()
    projects[name] =
      rec.workspaceId && !rec.archived ? { ...rec, ...(await refreshAddress(rec)) } : rec
  }
  await update((r) => ({
    ...r,
    router,
    projects
  }))
  if (record.router) {
    showRouter(record.router)
  }
  const list = await Promise.all(names.map((n) => readProject(home, n, projects[n])))
  useHomeStore.setState({
    projects: list.sort((a, b) => projects[b.id].createdAt - projects[a.id].createdAt)
  })
  return true
}
