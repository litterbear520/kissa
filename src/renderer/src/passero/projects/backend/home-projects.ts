import { useAppStore } from '@/store'
import { translate } from '@/i18n/i18n'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { LaunchConfig, Project, ProjectGlyph } from '../model'
import { homeActions, useHomeStore } from '../store'
import { joinPath, listDir, makeDir, readText, writeIfMissing, writeOrEdit } from './home-fs'
import { DEFAULT_LAUNCH, type ProjectRecord } from './home-record'
import { currentHomePath, currentRecord, sessionOf, updateRecord } from './home-state'
import {
  GOAL,
  INSTRUCTIONS,
  MEMORY_START,
  PLACEHOLDERS,
  REPOS,
  leadFirstPrompt,
  memoryItems,
  projectAgentsFile,
  readField,
  readTitle,
  firstSentence,
  repoNamesIn,
  type Field,
  type RepoPointer
} from './home-texts'
import { folderWorkspace, homeGroupId } from './lead-launch'
import { startLead } from './project-leads'

export type CreateProjectInput = {
  name: string
  glyph: ProjectGlyph
  goal: string
  instructions?: string
  repos: string[]
  lead: LaunchConfig
  worker: LaunchConfig
}

export const blankProject = (): ProjectRecord => ({
  workspaceId: '',
  launch: DEFAULT_LAUNCH,
  at: null,
  address: null,
  runs: [],
  glyph: { icon: 'box', color: '#3fb6a8' },
  worker: DEFAULT_LAUNCH,
  pinned: false,
  archived: false,
  createdAt: 0
})

export function projectFolderName(name: string): string | null {
  const folder = name.trim()
  return folder && !/[/\\]/.test(folder) && !folder.startsWith('.') ? folder : null
}

/** Where AGENTS.md says the repo is, what its README says it is, and from its origin remote where
 *  to clone it. */
export async function pointerOf(
  repo: Pick<Repo, 'path' | 'displayName' | 'connectionId' | 'gitRemoteIdentity'>
): Promise<RepoPointer> {
  const local = !repo.connectionId
  const [probed, readme] = await Promise.all([
    local ? window.api.projects?.probeMemberPath({ path: repo.path }).catch(() => null) : null,
    local ? readText(joinPath(repo.path, 'README.md')).catch(() => null) : null
  ])
  return {
    name: repo.displayName,
    what: readme ? firstSentence(readme) : null,
    path: repo.path,
    remote: probed?.gitRemoteIdentity?.remoteUrl ?? repo.gitRemoteIdentity?.remoteUrl ?? null
  }
}

export function pointersFor(keys: string[]): Promise<RepoPointer[]> {
  const repos = useAppStore.getState().repos
  return Promise.all(
    keys.flatMap((key) => {
      const repo = repos.find((r) => r.id === key || r.displayName === key || r.path === key)
      return repo ? [pointerOf(repo)] : []
    })
  )
}

/** The repos here as AGENTS.md names them, to read a 仓库 section back by path. */
export const knownRepos = (): Pick<RepoPointer, 'name' | 'path'>[] =>
  useAppStore.getState().repos.map((r) => ({ name: r.displayName, path: r.path }))

const sectionOf = (agents: string, field: Field): string => {
  const text = readField(agents, field) ?? ''
  return PLACEHOLDERS.has(text) ? '' : text
}

function projectOf(
  name: string,
  rec: ProjectRecord,
  agents: string,
  extra: Partial<Project>
): Project {
  return {
    id: name,
    name: readTitle(agents) ?? name,
    glyph: rec.glyph,
    goal: sectionOf(agents, GOAL),
    instructions: sectionOf(agents, INSTRUCTIONS),
    repos: repoNamesIn(readField(agents, REPOS), knownRepos()),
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

export async function readProject(
  home: string,
  name: string,
  rec: ProjectRecord
): Promise<Project> {
  const folder = joinPath(home, 'projects', name)
  const agents = (await readText(joinPath(folder, 'AGENTS.md'))) ?? ''
  const memory = memoryItems((await readText(joinPath(folder, 'memory', 'MEMORY.md'))) ?? '')
  const files = (await listDir(joinPath(folder, 'files')))
    .filter((f) => !f.isDirectory && !f.name.startsWith('.'))
    .map((f) => ({ name: f.name, kind: f.name.split('.').pop() ?? '' }))
  return projectOf(name, rec, agents, { memory, files })
}

const creating = new Set<string>()

async function nameTaken(home: string, name: string): Promise<boolean> {
  const key = name.toLocaleLowerCase()
  const same = (n: string): boolean => n.trim().toLocaleLowerCase() === key
  return (
    creating.has(key) ||
    useHomeStore.getState().projects.some((p) => same(p.id) || same(p.name)) ||
    Object.keys(currentRecord().projects).some(same) ||
    (await listDir(joinPath(home, 'projects'))).some((e) => same(e.name))
  )
}

/** Writes the Project's folder and record, then starts its Lead without waiting for it. */
export async function createProject(input: CreateProjectInput): Promise<string> {
  const home = currentHomePath()
  if (!home) {
    throw new Error(translate('passero.homeBackend.noHome', 'Set up the Router first'))
  }
  const name = projectFolderName(input.name)
  if (!name) {
    throw new Error(
      translate('passero.homeBackend.badName', '“{{name}}” cannot be a folder name', {
        name: input.name
      })
    )
  }
  const key = name.toLocaleLowerCase()
  if (await nameTaken(home, name)) {
    throw new Error(
      translate('passero.homeBackend.nameTaken', 'A Project named “{{name}}” already exists', {
        name
      })
    )
  }
  creating.add(key)
  try {
    const folder = joinPath(home, 'projects', name)
    const text = {
      name,
      goal: input.goal,
      instructions: input.instructions ?? '',
      repos: await pointersFor(input.repos)
    }
    await makeDir(joinPath(folder, 'memory'))
    await makeDir(joinPath(folder, 'files'))
    const agentsPath = joinPath(folder, 'AGENTS.md')
    await writeOrEdit(agentsPath, projectAgentsFile(text, input.worker), (t) => t)
    await writeIfMissing(joinPath(folder, 'memory', 'MEMORY.md'), MEMORY_START)
    const workspaceId = await folderWorkspace(await homeGroupId(home), folder, name)
    const rec: ProjectRecord = {
      ...blankProject(),
      workspaceId,
      launch: input.lead,
      glyph: input.glyph,
      worker: input.worker,
      createdAt: Date.now()
    }
    await updateRecord((r) => ({ ...r, projects: { ...r.projects, [name]: rec } }))
    homeActions.addProject(projectOf(name, rec, (await readText(agentsPath)) ?? '', {}))
  } finally {
    creating.delete(key)
  }
  void startLead(name, leadFirstPrompt(name)).catch(() => {})
  return name
}
