// Projects in the Home repo: projects/<name>/ holds the Project's instructions (AGENTS.md), memory/ and files/,
// and its Lead runs in a folder workspace rooted there.
import { useAppStore } from '@/store'
import type { LaunchConfig, Project, ProjectGlyph } from '../model'
import { homeActions, useHomeStore } from '../store'
import { joinPath, listDir, makeDir, readText, writeIfMissing, writeOrEdit } from './home-fs'
import { DEFAULT_LAUNCH, type ProjectRecord } from './home-record'
import { currentHomePath, currentRecord, sessionOf, updateRecord } from './home-state'
import {
  CLAUDE_POINTER,
  GOAL,
  INSTRUCTIONS,
  LEAD_ROLE,
  MEMORY_START,
  REPOS,
  leadFirstPrompt,
  leadResumePrompt,
  leadRole,
  projectAgentsFile,
  readSection,
  repoNamesIn,
  upsertSection,
  type RepoPointer
} from './home-texts'
import { folderWorkspace, homeGroupId, launchLead, stopLead } from './lead-launch'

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

export const blankProject = (): ProjectRecord => ({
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

/** The folder name a Project gets under projects/; null when the name cannot be a folder. */
export function projectFolderName(name: string): string | null {
  const folder = name.trim()
  return folder && !/[/\\]/.test(folder) && !folder.startsWith('.') ? folder : null
}

function pointersFor(keys: string[]): RepoPointer[] {
  const repos = useAppStore.getState().repos
  return keys.flatMap((key) => {
    const repo = repos.find((r) => r.id === key || r.displayName === key || r.path === key)
    return repo ? [{ name: repo.displayName, path: repo.path, repoId: repo.id }] : []
  })
}

function projectOf(
  name: string,
  rec: ProjectRecord,
  agents: string,
  extra: Partial<Project>
): Project {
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

export async function readProject(
  home: string,
  name: string,
  rec: ProjectRecord
): Promise<Project> {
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

/** Opens a Project: its folder under projects/, its own workspace, and its Lead, which speaks first. */
export async function createProject(input: CreateProjectInput): Promise<string> {
  const home = currentHomePath()
  const name = projectFolderName(input.name)
  if (!home || !name) {
    throw new Error(home ? `“${input.name}” cannot be a folder name` : 'No Home repo yet')
  }
  const folder = joinPath(home, 'projects', name)
  const text = {
    name,
    goal: input.goal,
    instructions: input.instructions ?? '',
    repos: pointersFor(input.repos)
  }
  await makeDir(joinPath(folder, 'memory'))
  await makeDir(joinPath(folder, 'files'))
  const agentsPath = joinPath(folder, 'AGENTS.md')
  await writeOrEdit(agentsPath, projectAgentsFile(text, input.worker), (t) =>
    upsertSection(t, LEAD_ROLE, leadRole(name, input.worker))
  )
  await writeIfMissing(joinPath(folder, 'CLAUDE.md'), CLAUDE_POINTER)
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
  // The page owns the workspace before the Lead opens it, so the page stays.
  homeActions.addProject(projectOf(name, rec, (await readText(agentsPath)) ?? '', {}))
  const started = { ...rec, ...(await launchLead(workspaceId, input.lead, leadFirstPrompt(name))) }
  await updateRecord((r) => ({ ...r, projects: { ...r.projects, [name]: started } }))
  homeActions.updateProject(name, { leadSession: sessionOf(started) })
  return name
}

async function applyLeadRunning(name: string, archived: boolean): Promise<void> {
  const rec = currentRecord().projects[name]
  if (!rec?.workspaceId || rec.archived === archived) {
    return
  }
  const stopped = { ...rec, archived, address: null, terminal: null, tabId: null }
  await updateRecord((r) => ({ ...r, projects: { ...r.projects, [name]: stopped } }))
  if (archived) {
    stopLead(rec)
    return
  }
  const started = {
    ...stopped,
    ...(await launchLead(rec.workspaceId, rec.launch, leadResumePrompt(name)))
  }
  await updateRecord((r) => ({ ...r, projects: { ...r.projects, [name]: started } }))
  homeActions.updateProject(name, { leadSession: sessionOf(started) })
}

// One change at a time per Project: the page's own toggle and an explicit call meet here, and the later one waits.
const leadChanges = new Map<string, Promise<void>>()

function setLeadRunning(name: string, archived: boolean): Promise<void> {
  const next = (leadChanges.get(name) ?? Promise.resolve()).then(() =>
    applyLeadRunning(name, archived)
  )
  leadChanges.set(
    name,
    next.catch(() => {})
  )
  return next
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
    if (!currentHomePath() || s.projects === prev.projects) {
      return
    }
    for (const p of s.projects) {
      const rec = currentRecord().projects[p.id]
      if (!rec) {
        continue
      }
      if (p.archived !== rec.archived) {
        void setLeadRunning(p.id, p.archived)
      }
      const changed =
        p.pinned !== rec.pinned ||
        p.glyph !== rec.glyph ||
        p.lead !== rec.launch ||
        p.worker !== rec.worker
      if (changed) {
        const next = { pinned: p.pinned, glyph: p.glyph, launch: p.lead, worker: p.worker }
        void updateRecord((r) => ({
          ...r,
          projects: { ...r.projects, [p.id]: { ...r.projects[p.id], ...next } }
        }))
      }
    }
  })
}
