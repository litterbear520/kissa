// The Home repo this computer uses and Passero's record in it, kept in one place so every write goes through one queue.
import type { SessionRef } from '../model'
import { joinPath, makeDir, writeText } from './home-fs'
import { EMPTY_RECORD, serializeHomeRecord, type HomeRecord, type LeadRecord } from './home-record'

const HOME_PATH_KEY = 'passero.home.repoPath'

let homePath: string | null = null
let record: HomeRecord = EMPTY_RECORD
let saving: Promise<void> = Promise.resolve()

export const currentHomePath = (): string | null => homePath
export const currentRecord = (): HomeRecord => record

export function openHomeRecord(path: string, read: HomeRecord): void {
  homePath = path
  record = read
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
  } catch {
    // The Router page's empty state asks for the repo again.
  }
}

export const statePath = (home: string): string => joinPath(home, '.passero', 'state.json')

/** Applies a change to the record at once and writes it; writes run one at a time in call order. */
export function updateRecord(change: (r: HomeRecord) => HomeRecord): Promise<void> {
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

export function sessionOf(lead: LeadRecord | null): SessionRef | null {
  return lead?.workspaceId
    ? { worktreeId: lead.workspaceId, tabId: lead.tabId, hostId: null }
    : null
}
