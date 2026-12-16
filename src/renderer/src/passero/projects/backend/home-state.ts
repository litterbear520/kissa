import { parsePaneKey } from '../../../../../shared/workspace-layout/stable-pane-id'
import type { SessionRef } from '../model'
import { useHomeStore } from '../store'
import { joinPath, makeDir, writeText } from './home-fs'
import { EMPTY_RECORD, serializeHomeRecord, type HomeRecord, type LeadRecord } from './home-record'

const HOME_PATH_KEY = 'passero.home.repoPath'

let homePath: string | null = null
let record: HomeRecord = EMPTY_RECORD
let saving: Promise<void> = Promise.resolve()
let loading: Promise<unknown> = Promise.resolve()

export const currentHomePath = (): string | null => homePath
export const currentRecord = (): HomeRecord => record

/** Settles once the saved Home repo has been read (or found missing), so "no Home" is known, not just not loaded yet. */
export const homeLoaded = (): Promise<unknown> => loading

export function trackHomeLoad<T>(load: Promise<T>): Promise<T> {
  loading = load.catch(() => {})
  return load
}

export function openHomeRecord(path: string, read: HomeRecord): void {
  homePath = path
  record = read
  useHomeStore.setState({ homePath: path })
}

export function savedHomePath(): string | null {
  try {
    return localStorage.getItem(HOME_PATH_KEY)
  } catch {
    return null
  }
}

export function rememberHomePath(path: string): void {
  try {
    localStorage.setItem(HOME_PATH_KEY, path)
  } catch {}
}

export const statePath = (home: string): string => joinPath(home, '.passero', 'state.json')

export function updateRecord(change: (r: HomeRecord) => HomeRecord): Promise<void> {
  const next = change(record)
  if (next === record) {
    return saving
  }
  record = next
  const home = homePath
  const text = serializeHomeRecord(record)
  // Each write carries the whole record, so one that failed is made good by the next.
  const write = saving.then(async () => {
    if (home) {
      await makeDir(joinPath(home, '.passero'))
      await writeText(statePath(home), text)
    }
  })
  saving = write.catch(() => {})
  return write
}

/** Where the page opens the Lead: its terminal pane or its chat; only its workspace while it does not run. */
export function sessionOf(lead: LeadRecord | null): SessionRef | null {
  if (!lead?.workspaceId) {
    return null
  }
  const at = lead.at
  return {
    worktreeId: lead.workspaceId,
    tabId: (at?.kind === 'terminal' && at.pane && parsePaneKey(at.pane)?.tabId) || null,
    hostId: null,
    paneKey: at?.kind === 'terminal' ? at.pane : null,
    chatSessionId: at?.kind === 'chat' ? at.session : null
  }
}
