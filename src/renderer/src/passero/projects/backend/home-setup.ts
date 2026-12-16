import { useAppStore } from '@/store'
import type { LaunchConfig, RouterConfig, Surface } from '../model'
import { useHomeStore } from '../store'
import { joinPath, listDir, makeDir, readText, writeIfMissing, writeOrEdit } from './home-fs'
import { parseHomeRecord, withLeadAt, type LeadRecord, type ProjectRecord } from './home-record'
import {
  currentRecord,
  rememberHomePath,
  savedHomePath,
  sessionOf,
  statePath,
  trackHomeLoad,
  updateRecord,
  openHomeRecord
} from './home-state'
import {
  CLAUDE_POINTER,
  MEMORY_START,
  OTHER_REPOS,
  ROUTER_ROLE,
  addSectionIfAbsent,
  upsertSection,
  homeAgentsFile,
  readSection,
  repoPointerLines,
  routerAgentsFile,
  routerFirstPrompt,
  routerRole,
  type RepoPointer
} from './home-texts'
import { blankProject, readProject } from './home-projects'
import { folderWorkspace, homeGroupId, launchLead, refreshAddress } from './lead-launch'

function localRepos(home: string): RepoPointer[] {
  return useAppStore
    .getState()
    .repos.filter((r) => !r.connectionId && r.path !== home && r.kind !== 'folder')
    .map((r) => ({ name: r.displayName, path: r.path, repoId: r.id }))
}

// Orca's file bridge allows only a registered repo's own (canonical) path: /var/… is refused once /private/var/… is registered.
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
    upsertSection(t, ROUTER_ROLE, routerRole(worker))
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
    // Without a running Router the setup page shows again, which starts it anew.
    session: lead.tabId ? sessionOf(lead) : null,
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

export type HomeRepoChoice =
  | { kind: 'existing'; repoId: string; path: string }
  | { kind: 'new'; name: string; parentPath?: string }

export type SetupHomeInput = {
  repo: HomeRepoChoice
  agent: string
  surface: Surface
  model?: string | null
  effort?: string | null
  worker?: LaunchConfig
  repos?: RepoPointer[]
}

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
  const known = prior?.workspaceId === workspaceId ? await refreshAddress(prior) : null
  // The Router page shows only once its agent runs; a failed start leaves the setup page and its error.
  const lead = known?.tabId
    ? { ...known, launch, worker }
    : withLeadAt(
        {
          ...(known ?? { address: null, terminal: null, tabId: null, former: [], runs: [] }),
          workspaceId,
          launch,
          worker
        },
        await launchLead(workspaceId, launch, routerFirstPrompt())
      )
  await updateRecord((r) => ({ ...r, router: lead }))
  await showRouter(home, lead)
}

export function loadHome(): Promise<boolean> {
  return trackHomeLoad(readHome())
}

async function readHome(): Promise<boolean> {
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
