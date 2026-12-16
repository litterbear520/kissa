import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import type { Project } from '../model'
import { homeActions, useHomeStore } from '../store'
import { joinPath, makeDir, movePath } from './home-fs'
import { withLeadAt, type ProjectRecord } from './home-record'
import { currentHomePath, currentRecord, sessionOf, updateRecord } from './home-state'
import { leadResumePrompt } from './home-texts'
import { launchLead, leadRunning, stopLead } from './lead-launch'

export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

export const displayName = (id: string): string =>
  useHomeStore.getState().projects.find((p) => p.id === id)?.name ?? id

// Several starts, stops and saves of one Project run one after another.
const queues = new Map<string, Promise<void>>()

export function inTurn(key: string, task: () => Promise<void>): Promise<void> {
  const next = (queues.get(key) ?? Promise.resolve()).then(task)
  queues.set(
    key,
    next.catch(() => {})
  )
  return next
}

async function saveProjectRecord(
  name: string,
  change: (rec: ProjectRecord) => ProjectRecord
): Promise<void> {
  const saved: { rec?: ProjectRecord } = {}
  const write = updateRecord((r) => {
    const rec = r.projects[name]
    if (!rec) {
      return r
    }
    saved.rec = change(rec)
    return { ...r, projects: { ...r.projects, [name]: saved.rec } }
  })
  if (saved.rec) {
    homeActions.updateProject(name, { leadSession: sessionOf(saved.rec) })
  }
  await write
}

function leadDidNotStart(name: string, error: unknown, retry: () => void): void {
  toast.error(
    translate('passero.homeBackend.leadFailed', 'The Lead of {{name}} did not start', {
      name: displayName(name)
    }),
    {
      id: `passero-lead-${name}`,
      description: messageOf(error),
      action: { label: translate('passero.homeBackend.retry', 'Retry'), onClick: retry }
    }
  )
}

/** Starts the Project's Lead unless its own tab still runs; a failure stays on screen with a retry. */
export function startLead(name: string, prompt = leadResumePrompt(name)): Promise<void> {
  return inTurn(name, async () => {
    const rec = currentRecord().projects[name]
    if (!rec?.workspaceId || rec.archived || leadRunning(rec)) {
      return
    }
    const at = await launchLead(rec.workspaceId, rec.launch, prompt).catch((error: unknown) => {
      leadDidNotStart(name, error, () => void startLead(name, prompt))
      throw error
    })
    await saveProjectRecord(name, (r) => withLeadAt(r, at))
  })
}

// A change already queued toward the same end is not queued twice; its caller gets that change's outcome.
const changes = new Map<string, { archived: boolean; done: Promise<void> }>()

export function setLeadRunning(name: string, archived: boolean): Promise<void> {
  const queued = changes.get(name)
  if (queued?.archived === archived) {
    return queued.done
  }
  const done: Promise<void> = inTurn(name, () =>
    archived ? stopProjectLead(name) : reopenLead(name)
  ).finally(() => {
    if (changes.get(name)?.done === done) {
      changes.delete(name)
    }
  })
  changes.set(name, { archived, done })
  return done
}

async function stopProjectLead(name: string): Promise<void> {
  const rec = currentRecord().projects[name]
  if (!rec?.workspaceId || rec.archived) {
    return
  }
  stopLead(rec)
  await saveProjectRecord(name, (r) => ({
    ...withLeadAt(r, { address: null, terminal: null, tabId: null }),
    archived: true
  }))
}

// The record stays archived until the new Lead runs, so a failed reopen can be retried as it was.
async function reopenLead(name: string): Promise<void> {
  const rec = currentRecord().projects[name]
  if (!rec?.workspaceId || (!rec.archived && leadRunning(rec))) {
    return
  }
  const at = await launchLead(rec.workspaceId, rec.launch, leadResumePrompt(name)).catch(
    (error: unknown) => {
      homeActions.setArchived(name, rec.archived)
      leadDidNotStart(name, error, () => void reopenProject(name))
      throw error
    }
  )
  await saveProjectRecord(name, (r) => ({ ...withLeadAt(r, at), archived: false }))
}

export function archiveProject(name: string): Promise<void> {
  homeActions.setArchived(name, true)
  return setLeadRunning(name, true)
}

export function reopenProject(name: string): Promise<void> {
  homeActions.setArchived(name, false)
  return setLeadRunning(name, false)
}

const MOVE_TRIES = 3

// A Lead's closing terminal can hold the folder for a moment on Windows.
async function moveAway(from: string, to: string): Promise<void> {
  for (let tries = 1; ; tries++) {
    try {
      return await movePath(from, to)
    } catch (error) {
      if (tries >= MOVE_TRIES) {
        throw error
      }
      await new Promise((r) => setTimeout(r, 700))
    }
  }
}

/** Stops the Lead and moves the folder to .passero/deleted/, so nothing is lost and a later scan does not list it again. */
export async function deleteProject(project: Project): Promise<void> {
  const name = project.id
  const home = currentHomePath()
  const rec = currentRecord().projects[name]
  if (!home || !rec) {
    return
  }
  stopLead(rec)
  const kept = joinPath(home, '.passero', 'deleted')
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  try {
    await makeDir(kept)
    await moveAway(joinPath(home, 'projects', name), joinPath(kept, `${name}-${stamp}`))
  } catch (error) {
    useHomeStore.setState((s) =>
      s.projects.some((p) => p.id === name) ? {} : { projects: [...s.projects, project] }
    )
    toast.error(
      translate('passero.homeBackend.deleteFailed', 'Could not delete {{name}}', {
        name: project.name
      }),
      { description: messageOf(error) }
    )
    return
  }
  await updateRecord((r) => {
    const { [name]: _gone, ...projects } = r.projects
    return { ...r, projects }
  })
  const folderId = rec.workspaceId.replace(/^folder:/, '')
  await useAppStore
    .getState()
    .deleteFolderWorkspace(folderId)
    .catch((error: unknown) => console.warn('[passero] Project workspace not removed:', error))
}
