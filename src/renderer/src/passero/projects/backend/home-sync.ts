import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { projectIdOf, projectKey, type LaunchConfig, type OwnerKey } from '../model'
import { useHomeStore } from '../store'
import { feedbackActions, type SavedField } from '../home-feedback'
import { joinPath, writeOrEdit } from './home-fs'
import { currentHomePath, currentRecord, updateRecord } from './home-state'
import {
  MEMORY_START,
  REPOS,
  editMemory,
  editProjectAgents,
  readField,
  repoSection,
  type ProjectEdit
} from './home-texts'
import { pointersFor } from './home-projects'
import { deleteProject, displayName, inTurn, messageOf, setLeadRunning } from './project-leads'

type Field = SavedField | 'repos'
type Pending = { fields: Set<Field>; removed: string[]; added: string[] }

const SAVE_MS = 500
const IN_AGENTS: readonly Field[] = ['name', 'goal', 'instructions', 'repos', 'worker']

function minus(list: string[], other: string[]): string[] {
  return list.filter((x) => !other.includes(x))
}

/** Writes the settings changed in the window back to the files they were read from: only those
 *  fields, into the file as it is on disk at the write, so text written elsewhere stays. */
async function saveProjectFiles(id: string, pending: Pending): Promise<void> {
  const home = currentHomePath()
  const project = useHomeStore.getState().projects.find((p) => p.id === id)
  if (!home || !project) {
    return
  }
  const folder = joinPath(home, 'projects', id)
  const name = project.name.trim() || id
  const has = (f: Field) => pending.fields.has(f)
  const pointers = has('repos') ? await pointersFor(project.repos) : []
  const edits = (text: string): ProjectEdit[] => [
    ...(has('name') ? [{ field: 'name' as const, name }] : []),
    ...(has('goal') ? [{ field: 'goal' as const, text: project.goal }] : []),
    ...(has('instructions')
      ? [{ field: 'instructions' as const, text: project.instructions }]
      : []),
    ...(has('repos')
      ? [
          {
            field: 'repos' as const,
            text: repoSection(project.repos, readField(text, REPOS), pointers)
          }
        ]
      : []),
    ...(has('name') || has('worker')
      ? [{ field: 'role' as const, name, worker: project.worker }]
      : [])
  ]
  if (IN_AGENTS.some(has)) {
    const edit = (text: string) => edits(text).reduce(editProjectAgents, text)
    await writeOrEdit(joinPath(folder, 'AGENTS.md'), edit(`# ${name}\n`), edit)
  }
  if (pending.fields.has('memory')) {
    await writeOrEdit(
      joinPath(folder, 'memory', 'MEMORY.md'),
      editMemory(MEMORY_START, [], pending.added),
      (t) => editMemory(t, pending.removed, pending.added)
    )
  }
  if (pending.fields.has('lead') || pending.fields.has('worker')) {
    await updateRecord((r) =>
      r.projects[id]
        ? {
            ...r,
            projects: {
              ...r.projects,
              [id]: { ...r.projects[id], launch: project.lead, worker: project.worker }
            }
          }
        : r
    )
  }
}

/** The fields of this flush show the failure, or lose an earlier one, next to their inputs. */
function showSaved(owner: OwnerKey, fields: Set<Field>, error: unknown): void {
  const message = error === null ? null : messageOf(error)
  for (const field of fields) {
    if (field !== 'repos') {
      feedbackActions.setSaveError(owner, field, message)
    }
  }
  if (message && fields.has('repos')) {
    toast.error(
      translate('passero.homeBackend.saveFailed', 'Could not save {{name}}', {
        name: displayName(projectIdOf(owner) ?? '')
      }),
      { id: `passero-save-${owner}`, description: message }
    )
  }
}

function saveRouterLead(lead: LaunchConfig): void {
  const write = updateRecord((r) =>
    r.router ? { ...r, router: { ...r.router, launch: lead } } : r
  )
  void write.then(
    () => feedbackActions.setSaveError('router', 'lead', null),
    (error: unknown) => feedbackActions.setSaveError('router', 'lead', messageOf(error))
  )
}

export function installHomeSync(): () => void {
  const pending = new Map<string, Pending>()
  const timers = new Map<string, ReturnType<typeof setTimeout>>()

  const flush = (id: string): void => {
    timers.delete(id)
    void inTurn(`files:${id}`, async () => {
      const work = pending.get(id)
      if (!work) {
        return
      }
      pending.delete(id)
      try {
        await saveProjectFiles(id, work)
        showSaved(projectKey(id), work.fields, null)
      } catch (error) {
        // Kept for the next save, which writes the latest text anyway.
        const later = pending.get(id)
        pending.set(id, {
          fields: new Set([...work.fields, ...(later?.fields ?? [])]),
          removed: [...work.removed, ...(later?.removed ?? [])],
          added: [...work.added, ...(later?.added ?? [])]
        })
        showSaved(projectKey(id), work.fields, error)
      }
    })
  }

  const edit = (id: string, change: Pending): void => {
    const prior = pending.get(id)
    pending.set(id, {
      fields: new Set([...(prior?.fields ?? []), ...change.fields]),
      removed: [...(prior?.removed ?? []), ...change.removed],
      added: [...minus(prior?.added ?? [], change.removed), ...change.added]
    })
    const timer = timers.get(id)
    if (timer) {
      clearTimeout(timer)
    }
    timers.set(
      id,
      setTimeout(() => flush(id), SAVE_MS)
    )
  }

  const unsubscribe = useHomeStore.subscribe((s, prev) => {
    if (!currentHomePath()) {
      return
    }
    const router = currentRecord().router
    if (s.router !== prev.router && s.router && router && s.router.lead !== router.launch) {
      saveRouterLead(s.router.lead)
    }
    for (const id of s.deleting) {
      const project = s.projects.find((p) => p.id === id)
      if (!prev.deleting.includes(id) && project) {
        void inTurn(id, async () => {
          await deleteProject(project)
        }).finally(() =>
          useHomeStore.setState((now) => ({ deleting: now.deleting.filter((x) => x !== id) }))
        )
      }
    }
    if (s.projects === prev.projects) {
      return
    }
    for (const p of s.projects) {
      const rec = currentRecord().projects[p.id]
      const before = prev.projects.find((x) => x.id === p.id)
      if (!rec || !before) {
        continue
      }
      if (p.archived !== rec.archived) {
        void setLeadRunning(p.id, p.archived).catch(() => {})
      }
      // Starts and stops read the record at once; the files follow in the next flush.
      if (
        p.pinned !== rec.pinned ||
        p.glyph !== rec.glyph ||
        p.lead !== rec.launch ||
        p.worker !== rec.worker
      ) {
        const next = { pinned: p.pinned, glyph: p.glyph, launch: p.lead, worker: p.worker }
        void updateRecord((r) => ({
          ...r,
          projects: { ...r.projects, [p.id]: { ...r.projects[p.id], ...next } }
        })).catch((error: unknown) => console.warn('[passero] Project record not saved:', error))
      }
      const fields = new Set<Field>()
      const changed: [Field, boolean][] = [
        ['name', p.name !== before.name],
        ['goal', p.goal !== before.goal],
        ['instructions', p.instructions !== before.instructions],
        ['repos', p.repos !== before.repos],
        ['worker', p.worker !== before.worker],
        ['lead', p.lead !== before.lead],
        ['memory', p.memory !== before.memory]
      ]
      for (const [field, yes] of changed) {
        if (yes) {
          fields.add(field)
        }
      }
      if (fields.size) {
        edit(p.id, {
          fields,
          removed: minus(before.memory, p.memory),
          added: minus(p.memory, before.memory)
        })
      }
    }
  })
  return () => {
    unsubscribe()
    for (const timer of timers.values()) {
      clearTimeout(timer)
    }
    timers.clear()
  }
}
