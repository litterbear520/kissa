import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import { blockRemovalForUnsavedFiles } from '@/components/sidebar/workspace-actions/deletion/removal-unsaved-files'
import { deleteFolderWorkspaceUnlessUnsaved } from '@/components/sidebar/workspace-actions/deletion/folder-workspace-delete'
import { getExecutionHostIdForFolderWorkspace } from '@/lib/workspace/ownership/folder-workspace-runtime-owner'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import type { Project } from '../model'
import { homeActions, useHomeStore } from '../store'
import { joinPath, makeDir, movePath } from './home-fs'
import type { HomeRecord, LeadRecord, ProjectRecord } from './home-record'
import { currentHomePath, currentRecord, sessionOf, updateRecord } from './home-state'
import { leadResumePrompt, routerFirstPrompt } from './home-texts'
import {
  launchLead,
  listTerminals,
  locateLead,
  stopLead,
  type LeadStart,
  type TerminalRow
} from './lead-launch'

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

/** `null` names the Router. */
type LeadName = string | null

const ROUTER_TURN = '\u0000router'
const turnOf = (name: LeadName): string => name ?? ROUTER_TURN

function leadIn(record: HomeRecord, name: LeadName): LeadRecord | null {
  return name === null ? record.router : (record.projects[name] ?? null)
}

/** Writes where the Lead runs now (`null`: it does not), and what the page opens. */
async function saveLeadAt(
  name: LeadName,
  start: LeadStart | null,
  extra: Partial<ProjectRecord> = {},
  unless?: (lead: LeadRecord) => boolean
): Promise<void> {
  const out: { saved?: LeadRecord } = {}
  const write = updateRecord((r) => {
    const lead = leadIn(r, name)
    if (!lead || unless?.(lead)) {
      return r
    }
    const at = { at: start?.at ?? null, address: start?.address ?? null }
    if (name === null) {
      const router = { ...r.router!, ...at }
      out.saved = router
      return { ...r, router }
    }
    const project = { ...r.projects[name], ...at, ...extra }
    out.saved = project
    return { ...r, projects: { ...r.projects, [name]: project } }
  })
  if (out.saved) {
    const session = sessionOf(out.saved)
    if (name === null) {
      homeActions.updateRouter({ session })
    } else {
      homeActions.updateProject(name, { leadSession: session })
    }
  }
  await write
}

/** Takes in where the host runs each Lead now, against the record read before `rows` were listed: a
 *  closed one stops being shown as running (unless `keepMissing`, for a list taken before the window
 *  published its panes), and one whose terminal handle Orca issued again is followed. A start or stop
 *  in between wins. */
export async function syncLeads(
  rows: readonly TerminalRow[],
  record: HomeRecord,
  keepMissing = false
): Promise<void> {
  const leads: [LeadName, LeadRecord][] = Object.entries(record.projects).filter(
    ([, p]) => p.workspaceId && !p.archived
  )
  if (record.router) {
    leads.unshift([null, record.router])
  }
  await Promise.all(
    leads.map(async ([name, lead]) => {
      const found = await locateLead(lead, rows)
      const same =
        found === undefined ||
        (found === null
          ? lead.at === null || keepMissing
          : JSON.stringify(found) === JSON.stringify({ at: lead.at, address: lead.address }))
      if (!same) {
        await saveLeadAt(name, found ?? null, {}, (now) => now.at !== lead.at)
      }
    })
  )
}

/** The Lead, read at the host again before a start, so a running one is never started twice. */
async function runningLead(lead: LeadRecord): Promise<LeadStart | null> {
  const rows = await listTerminals()
  return (await locateLead(lead, rows)) ?? null
}

function leadDidNotStart(name: LeadName, error: unknown, retry: () => void): void {
  toast.error(
    name === null
      ? translate('passero.homeBackend.routerFailed', 'The Router failed to start')
      : translate('passero.homeBackend.leadFailed', 'The Lead of {{name}} failed to start', {
          name: displayName(name)
        }),
    {
      id: `passero-lead-${name ?? 'router'}`,
      description: messageOf(error),
      action: { label: translate('passero.homeBackend.retry', 'Retry'), onClick: retry }
    }
  )
}

function firstPrompt(name: LeadName): string {
  return name === null ? routerFirstPrompt() : leadResumePrompt(name)
}

/** Starts the Lead unless it runs; with `restart`, stops the running one first. A failure stays on
 *  screen with a retry. */
export function startLead(name: LeadName, prompt = firstPrompt(name), restart = false) {
  return inTurn(turnOf(name), async () => {
    const lead = leadIn(currentRecord(), name)
    if (!lead?.workspaceId || (name !== null && currentRecord().projects[name]?.archived)) {
      return
    }
    const running = await runningLead(lead).catch((error: unknown) => {
      leadDidNotStart(name, error, () => void startLead(name, prompt, restart))
      throw error
    })
    if (running && !restart) {
      await saveLeadAt(name, running)
      return
    }
    if (running) {
      await stopLead({ workspaceId: lead.workspaceId, at: running.at })
      await saveLeadAt(name, null)
    }
    const at = await launchLead(lead.workspaceId, lead.launch, prompt).catch((error: unknown) => {
      leadDidNotStart(name, error, () => void startLead(name, prompt, restart))
      throw error
    })
    await saveLeadAt(name, at)
  })
}

/** Stops the Lead and leaves its Project as it is. */
export function pauseLead(name: LeadName): Promise<void> {
  return inTurn(turnOf(name), async () => {
    const lead = leadIn(currentRecord(), name)
    if (!lead?.workspaceId) {
      return
    }
    await stopLead(lead)
    await saveLeadAt(name, null)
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
  await stopLead(rec)
  await saveLeadAt(name, null, { archived: true })
}

// The record stays archived until the new Lead runs, so a failed reopen can be retried as it was.
async function reopenLead(name: string): Promise<void> {
  const rec = currentRecord().projects[name]
  if (!rec?.workspaceId) {
    return
  }
  const running = rec.archived
    ? null
    : await runningLead(rec).catch((error: unknown) => {
        leadDidNotStart(name, error, () => void reopenProject(name))
        throw error
      })
  if (running) {
    return
  }
  const at = await launchLead(rec.workspaceId, rec.launch, leadResumePrompt(name)).catch(
    (error: unknown) => {
      homeActions.setArchived(name, rec.archived)
      leadDidNotStart(name, error, () => void reopenProject(name))
      throw error
    }
  )
  await saveLeadAt(name, at, { archived: false })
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

/** The Project's own folder workspace, only when it still opens that Project's folder. */
function ownWorkspace(rec: ProjectRecord, folder: string): string | null {
  const id = rec.workspaceId.replace(/^folder:/, '')
  const workspace = selectFolderWorkspaces(useAppStore.getState()).find((w) => w.id === id)
  return workspace?.folderPath === folder ? id : null
}

/** Moves the folder to .passero/deleted/, so nothing is lost and a later scan does not list it, then
 *  forgets the record and removes the workspace. The page lets the Project go only once its folder
 *  moved; unsaved editor text in it refuses the delete before anything changes. */
export async function deleteProject(project: Project): Promise<boolean> {
  const name = project.id
  const home = currentHomePath()
  const rec = currentRecord().projects[name]
  if (!home || !rec) {
    return false
  }
  const folder = joinPath(home, 'projects', name)
  const workspaceId = rec.workspaceId ? ownWorkspace(rec, folder) : null
  if (
    workspaceId &&
    blockRemovalForUnsavedFiles(
      () => useAppStore.getState(),
      [
        {
          id: folderWorkspaceKey(workspaceId),
          hostId: getExecutionHostIdForFolderWorkspace(useAppStore.getState(), workspaceId)
        }
      ],
      project.name
    )
  ) {
    return false
  }
  await stopLead(rec)
  const kept = joinPath(home, '.passero', 'deleted')
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  try {
    await makeDir(kept)
    await moveAway(folder, joinPath(kept, `${name}-${stamp}`))
  } catch (error) {
    await saveLeadAt(name, null)
    toast.error(
      translate('passero.homeBackend.deleteFailed', 'Could not delete {{name}}', {
        name: project.name
      }),
      { description: messageOf(error) }
    )
    return false
  }
  await updateRecord((r) => {
    const { [name]: _gone, ...projects } = r.projects
    const moved = Object.fromEntries(Object.entries(r.moved).filter(([, to]) => to !== name))
    return { ...r, projects, moved }
  })
  homeActions.removeProject(name)
  const removed = workspaceId
    ? await (
        deleteFolderWorkspaceUnlessUnsaved(() => useAppStore.getState(), workspaceId) ??
        Promise.resolve(false)
      ).catch(() => false)
    : true
  if (!removed) {
    toast.error(
      translate(
        'passero.homeBackend.workspaceKept',
        '{{name}} was moved to .passero/deleted, but its sidebar workspace could not be deleted',
        { name: project.name }
      )
    )
  }
  return true
}
