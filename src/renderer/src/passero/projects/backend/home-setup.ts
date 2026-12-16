import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import type { LaunchConfig, RouterConfig, Surface } from '../model'
import { useHomeStore } from '../store'
import {
  joinPath,
  listDir,
  makeDir,
  readText,
  removeFile,
  writeIfMissing,
  writeOrEdit
} from './home-fs'
import { parseHomeRecord, type LeadRecord, type ProjectRecord } from './home-record'
import {
  currentHomePath,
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
  isClaudePointer,
  MEMORY_START,
  OTHER_REPOS,
  REPOS,
  ROUTER_ROLE,
  addFieldIfAbsent,
  homeAgentsFile,
  readField,
  repoPointerLines,
  routerAgentsFile,
  routerFirstPrompt,
  routerRole,
  withoutRepoIds,
  writeField,
  type Field,
  type RepoPointer
} from './home-texts'
import { blankProject, pointerOf, readProject } from './home-projects'
import { SHARED_SKILLS_PROMPT } from './shared-skills-prompt'
import { folderWorkspace, homeGroupId, launchLead, listTerminals } from './lead-launch'
import { startLead, syncLeads } from './project-leads'

function localRepos(home: string): Promise<RepoPointer[]> {
  return Promise.all(
    useAppStore
      .getState()
      .repos.filter((r) => !r.connectionId && r.path !== home && r.kind !== 'folder')
      .map(pointerOf)
  )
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

/** The one place a Home's skeleton is made, each part only where missing: AGENTS.md (an intro and
 *  其他仓库), shared skills in .agents/skills with .claude/skills linked to them, router/, projects/,
 *  and .passero/ left out of git. No CLAUDE.md: Claude reads AGENTS.md itself. */
async function createHomeSkeleton(home: string, worker: LaunchConfig, repos: RepoPointer[]) {
  const pointers = repoPointerLines(repos) || '（还没有）'
  await writeOrEdit(joinPath(home, 'AGENTS.md'), homeAgentsFile(repos), (t) =>
    addFieldIfAbsent(t, OTHER_REPOS, pointers)
  )
  await writeOrEdit(joinPath(home, '.gitignore'), '.passero/\n', (t) =>
    ignoresState(t) ? t : `${t}${t && !t.endsWith('\n') ? '\n' : ''}.passero/\n`
  )
  const skills = await window.api.passeroHome?.linkSharedSkills(home)
  if (skills && !skills.linked) {
    toast.warning(
      translate(
        'passero.homeBackend.skillsNotLinked',
        '.claude/skills could not link to .agents/skills: {{reason}}',
        {
          reason: skills.reason
        }
      )
    )
  }
  const router = joinPath(home, 'router')
  await makeDir(joinPath(router, 'memory'))
  await writeOrEdit(joinPath(router, 'AGENTS.md'), routerAgentsFile(worker), (t) =>
    writeField(t, ROUTER_ROLE, routerRole(worker))
  )
  await writeIfMissing(joinPath(router, 'memory', 'MEMORY.md'), MEMORY_START)
  await makeDir(joinPath(home, 'projects'))
}

/** CLAUDE.md files keep Claude from reading AGENTS.md: the ones Passero wrote in router/ and projects/
 *  go; the user's, the Home's own (an existing repo may have committed it) and those above are named. */
async function checkClaudeFiles(home: string, projects: string[], above: boolean): Promise<void> {
  const own = [
    home,
    joinPath(home, 'router'),
    ...projects.map((n) => joinPath(home, 'projects', n))
  ]
  const kept: string[] = []
  for (const dir of own) {
    const path = joinPath(dir, 'CLAUDE.md')
    const text = await readText(path)
    if (text !== null && dir !== home && isClaudePointer(text)) {
      await removeFile(path).catch((error: unknown) =>
        console.warn('[passero] CLAUDE.md not removed:', error)
      )
    } else if (text !== null) {
      kept.push(path)
    }
  }
  if (above) {
    kept.push(...((await window.api.passeroHome?.filesAbove(home, 'CLAUDE.md')) ?? []))
  }
  for (const path of kept) {
    toast.warning(translate('passero.homeBackend.claudeFile', 'CLAUDE.md: {{path}}', { path }), {
      id: `passero-claude-${path}`,
      duration: Number.POSITIVE_INFINITY,
      closeButton: true
    })
  }
}

async function showRouter(home: string, lead: LeadRecord): Promise<void> {
  const instructionsFile = joinPath(home, 'router', 'AGENTS.md')
  const role = readField((await readText(instructionsFile)) ?? '', ROUTER_ROLE) ?? ''
  const memoryFiles = (await listDir(joinPath(home, 'router', 'memory'))).length
  const prior = useHomeStore.getState().router
  const router: RouterConfig = {
    lead: lead.launch,
    // Without a running Router the setup page shows again, which starts it anew.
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
  await createHomeSkeleton(home, worker, input.repos ?? (await localRepos(home)))
  const projects = (await listDir(joinPath(home, 'projects')))
    .filter((e) => e.isDirectory && !e.name.startsWith('.'))
    .map((e) => e.name)
  await checkClaudeFiles(home, projects, true)
  const groupId = await homeGroupId(home)
  const workspaceId = await folderWorkspace(groupId, joinPath(home, 'router'), 'Router')
  const prior = currentRecord().router
  const kept = prior?.workspaceId === workspaceId ? prior : null
  await updateRecord((r) => ({
    ...r,
    router: { at: null, address: null, runs: [], ...kept, workspaceId, launch, worker }
  }))
  // The Router page shows only once its agent runs; a failed start leaves the setup page and its error.
  if (kept?.at) {
    const before = currentRecord()
    const rows = await listTerminals().catch(() => null)
    if (rows) {
      await syncLeads(rows, before)
    }
  }
  const running = currentRecord().router
  if (!running?.at) {
    const start = await launchLead(workspaceId, launch, routerFirstPrompt())
    await updateRecord((r) => (r.router ? { ...r, router: { ...r.router, ...start } } : r))
  }
  await showRouter(home, currentRecord().router!)
}

/** Starts one session at the Home's root with the Router's agent, given the blog's prompt for sorting
 *  shared skills and what Passero knows as suggested answers; the launch opens its tab. */
export async function organizeSharedSkills(): Promise<void> {
  const home = currentHomePath()
  const router = currentRecord().router
  if (!home || !router) {
    throw new Error(translate('passero.homeBackend.noHome', 'Set up the Router first'))
  }
  const repos = readField((await readText(joinPath(home, 'AGENTS.md'))) ?? '', OTHER_REPOS) ?? ''
  const known = [
    `Passero 已知、可当建议答案的信息：Home Repo 在 ${home}。`,
    repos ? `它列出的仓库：\n${repos}` : ''
  ]
    .filter(Boolean)
    .join('\n')
  const workspaceId = await folderWorkspace(await homeGroupId(home), home, 'Home')
  await launchLead(workspaceId, router.launch, `${SHARED_SKILLS_PROMPT}\n\n${known}`)
}

export function restartRouter(): Promise<void> {
  return startLead(null, routerFirstPrompt(), true)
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
  const names = (await listDir(joinPath(home, 'projects')))
    .filter((e) => e.isDirectory && !e.name.startsWith('.'))
    .map((e) => e.name)
  await updateRecord((r) => ({
    ...r,
    projects: Object.fromEntries(
      names.map((n): [string, ProjectRecord] => [n, r.projects[n] ?? blankProject()])
    )
  }))
  const before = currentRecord()
  const rows = await listTerminals().catch(() => null)
  if (rows) {
    await syncLeads(rows, before, true)
  }
  await checkClaudeFiles(home, names, false)
  await dropRepoIds([
    [joinPath(home, 'AGENTS.md'), OTHER_REPOS],
    ...names.map((n): [string, Field] => [joinPath(home, 'projects', n, 'AGENTS.md'), REPOS])
  ])
  const saved = currentRecord()
  if (saved.router) {
    await showRouter(home, saved.router)
  }
  const list = await Promise.all(names.map((n) => readProject(home, n, saved.projects[n])))
  useHomeStore.setState({
    projects: list.sort((a, b) => saved.projects[b.id].createdAt - saved.projects[a.id].createdAt)
  })
  return true
}

/** Files an older Passero wrote name Orca's repo ids, which differ per machine; they point by path now. */
async function dropRepoIds(files: [string, Field][]): Promise<void> {
  const known = await localRepos('')
  for (const [path, field] of files) {
    if (!/仓库 id/.test((await readText(path)) ?? '')) {
      continue
    }
    await writeOrEdit(path, '', (t) => {
      const section = readField(t, field)
      return section === null || !/仓库 id/.test(section)
        ? t
        : writeField(t, field, withoutRepoIds(section, known))
    }).catch((error: unknown) => console.warn('[passero] repo ids not removed:', error))
  }
}
