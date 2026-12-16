// Making a repo the Home repo and starting the Router in its router/ folder, and reading the Home repo back into the
// page store when Passero starts. The repo's files are the source of truth; state.json adds what they cannot show.
import { useAppStore } from '@/store'
import type { LaunchConfig, RouterConfig, Surface } from '../model'
import { useHomeStore } from '../store'
import { joinPath, listDir, makeDir, readText, writeIfMissing, writeOrEdit } from './home-fs'
import { parseHomeRecord, type LeadRecord, type ProjectRecord } from './home-record'
import {
  currentRecord,
  rememberHomePath,
  savedHomePath,
  sessionOf,
  statePath,
  updateRecord,
  openHomeRecord
} from './home-state'
import {
  CLAUDE_POINTER,
  MEMORY_START,
  OTHER_REPOS,
  ROUTER_ROLE,
  addSectionIfAbsent,
  homeAgentsFile,
  readSection,
  repoPointerLines,
  routerAgentsFile,
  routerFirstPrompt,
  routerRole,
  type RepoPointer
} from './home-texts'
import { blankProject, readProject } from './home-projects'
import {
  folderWorkspace,
  hasAgentTab,
  homeGroupId,
  launchLead,
  refreshAddress
} from './lead-launch'

function localRepos(home: string): RepoPointer[] {
  return useAppStore
    .getState()
    .repos.filter((r) => !r.connectionId && r.path !== home && r.kind !== 'folder')
    .map((r) => ({ name: r.displayName, path: r.path, repoId: r.id }))
}

/** The Home repo as Orca registered it: Orca reads and writes files only under a registered repo's own path,
 *  which is the canonical one (on macOS /var/… is registered as /private/var/…). */
async function homeRepoPath(choice: HomeRepoChoice): Promise<string> {
  const store = useAppStore.getState()
  const known =
    choice.kind === 'existing'
      ? store.repos.find((r) => r.id === choice.repoId || r.path === choice.path)
      : null
  if (known) {
    return known.path
  }
  const result =
    choice.kind === 'existing'
      ? await window.api.repos.add({ path: choice.path, kind: 'git' })
      : await window.api.repos.create({
          parentPath: choice.parentPath ?? (await window.api.repos.getDefaultCreateProjectParent()),
          name: choice.name,
          kind: 'git'
        })
  if ('error' in result) {
    throw new Error(result.error)
  }
  await store.fetchRepos({ runtimeEnvironmentId: null })
  return result.repo.path
}

const ignoresState = (text: string) =>
  text.split('\n').some((l) => l.trim() === '.passero/' || l.trim() === '.passero')

async function writeHomeFiles(home: string, worker: LaunchConfig, repos: RepoPointer[]) {
  const pointers = repoPointerLines(repos) || '（还没有）'
  await writeOrEdit(joinPath(home, 'AGENTS.md'), homeAgentsFile(repos), (t) =>
    addSectionIfAbsent(t, OTHER_REPOS, pointers)
  )
  await writeIfMissing(joinPath(home, 'CLAUDE.md'), CLAUDE_POINTER)
  await writeOrEdit(joinPath(home, '.gitignore'), '.passero/\n', (t) =>
    ignoresState(t) ? t : `${t}${t && !t.endsWith('\n') ? '\n' : ''}.passero/\n`
  )
  const router = joinPath(home, 'router')
  await makeDir(joinPath(router, 'memory'))
  await writeOrEdit(joinPath(router, 'AGENTS.md'), routerAgentsFile(worker), (t) =>
    addSectionIfAbsent(t, ROUTER_ROLE, routerRole(worker))
  )
  await writeIfMissing(joinPath(router, 'CLAUDE.md'), CLAUDE_POINTER)
  await writeIfMissing(joinPath(router, 'memory', 'MEMORY.md'), MEMORY_START)
  await makeDir(joinPath(home, 'projects'))
}

async function showRouter(
  home: string,
  lead: LeadRecord & { worker: LaunchConfig }
): Promise<void> {
  const instructionsFile = joinPath(home, 'router', 'AGENTS.md')
  const role = readSection((await readText(instructionsFile)) ?? '', ROUTER_ROLE) ?? ''
  const memoryFiles = (await listDir(joinPath(home, 'router', 'memory'))).length
  const prior = useHomeStore.getState().router
  const router: RouterConfig = {
    lead: lead.launch,
    session: sessionOf(lead),
    channels: prior?.channels ?? [],
    automations: prior?.automations ?? [],
    views: prior?.views ?? ['report'],
    chats: prior?.chats ?? [],
    connectors: prior?.connectors ?? [],
    instructionsFile,
    role,
    memoryFiles,
    files: prior?.files ?? []
  }
  useHomeStore.setState({ router })
}

/** An Orca repo to make the Home repo, or a new one by name (beside Orca's other new projects by default). */
export type HomeRepoChoice =
  | { kind: 'existing'; repoId: string; path: string }
  | { kind: 'new'; name: string; parentPath?: string }

export type SetupHomeInput = {
  repo: HomeRepoChoice
  /** The Router's agent and surface, chosen once. */
  agent: string
  surface: Surface
  model?: string | null
  effort?: string | null
  /** What the Router's own Workers run; defaults to the Router's agent. */
  worker?: LaunchConfig
  /** Pointers for Home's AGENTS.md; defaults to every local repo Orca knows. */
  repos?: RepoPointer[]
}

/** Makes a repo the Home repo and starts the Router in its router/ folder. Running it again starts nothing twice. */
export async function setupHome(input: SetupHomeInput): Promise<void> {
  const home = await homeRepoPath(input.repo)
  openHomeRecord(home, parseHomeRecord(await readText(statePath(home))))
  rememberHomePath(home)
  const launch: LaunchConfig = {
    agent: input.agent,
    model: input.model ?? null,
    effort: input.effort ?? null,
    surface: input.surface
  }
  const worker = input.worker ?? launch
  await writeHomeFiles(home, worker, input.repos ?? localRepos(home))
  const groupId = await homeGroupId(home)
  const workspaceId = await folderWorkspace(groupId, joinPath(home, 'router'), 'Router')
  const prior = currentRecord().router
  const known = prior?.workspaceId === workspaceId ? prior : null
  const running = known && hasAgentTab(workspaceId) ? await refreshAddress(known) : null
  const base = { workspaceId, launch, worker }
  // The page owns the workspace before the agent opens it, so the page stays.
  await showRouter(home, { ...base, address: null, terminal: null, tabId: null })
  const lead = running
    ? { ...running, ...base }
    : { ...base, ...(await launchLead(workspaceId, launch, routerFirstPrompt())) }
  await updateRecord((r) => ({ ...r, router: lead }))
  await showRouter(home, lead)
}

/** Reads the Home repo this computer uses into the page store; false when none is set up yet. */
export async function loadHome(): Promise<boolean> {
  const home = savedHomePath()
  if (!home || (await readText(joinPath(home, 'AGENTS.md'))) === null) {
    return false
  }
  openHomeRecord(home, parseHomeRecord(await readText(statePath(home))))
  const saved = currentRecord()
  const router = saved.router ? await refreshAddress(saved.router) : null
  const names = (await listDir(joinPath(home, 'projects')))
    .filter((e) => e.isDirectory && !e.name.startsWith('.'))
    .map((e) => e.name)
  const projects: Record<string, ProjectRecord> = {}
  for (const name of names) {
    const rec = saved.projects[name] ?? blankProject()
    projects[name] = rec.workspaceId && !rec.archived ? await refreshAddress(rec) : rec
  }
  await updateRecord((r) => ({ ...r, router, projects }))
  if (router) {
    await showRouter(home, router)
  }
  const list = await Promise.all(names.map((n) => readProject(home, n, projects[n])))
  useHomeStore.setState({
    projects: list.sort((a, b) => projects[b.id].createdAt - projects[a.id].createdAt)
  })
  return true
}
