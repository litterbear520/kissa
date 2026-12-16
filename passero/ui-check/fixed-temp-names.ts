import crypto from 'node:crypto'
import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import os from 'node:os'
import path from 'node:path'

// Temp folders show in the sidebar, tab titles, the shell prompt, settings and commands the drivers type (the e2e
// repo, its second worktree, the app's profile, a driver's scratch folder); mkdtemp's random suffix and the
// worktree's random UUID would make every run's shots differ. Every mkdtempSync in the runner and its workers gets
// a fixed name of the same length instead: main01 in the runner, work01.. in a worker, counted per prefix.
const randomUuid = crypto.randomUUID
const role = process.env.TEST_WORKER_INDEX === undefined ? 'main' : 'work'
const made = new Map<string, number>()
let worktrees = 0

function fixedMkdtemp(prefix: string): string {
  const count = (made.get(prefix) ?? 0) + 1
  made.set(prefix, count)
  const dir = `${prefix}${role}${String(count).padStart(2, '0')}`
  fs.rmSync(dir, { recursive: true, force: true })
  fs.mkdirSync(dir)
  return dir
}

// Only seedTestRepository's call names a folder (orca-e2e-worktree-<uuid> beside the repo); other callers keep real ids.
function fixedWorktreeUuid(
  options?: crypto.RandomUUIDOptions
): `${string}-${string}-${string}-${string}-${string}` {
  if (!new Error('caller probe').stack?.includes('global-setup')) {
    return randomUuid(options)
  }
  worktrees += 1
  const id: ReturnType<typeof randomUuid> =
    `00000000-0000-4000-8000-${role}${String(worktrees).padStart(8, '0')}`
  fs.rmSync(path.join(fs.realpathSync(os.tmpdir()), `orca-e2e-worktree-${id}`), {
    recursive: true,
    force: true
  })
  return id
}

Object.assign(fs, { mkdtempSync: fixedMkdtemp })
Object.assign(crypto, { randomUUID: fixedWorktreeUuid })
syncBuiltinESMExports()
