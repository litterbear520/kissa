import crypto from 'node:crypto'
import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import os from 'node:os'
import path from 'node:path'

// The e2e repo, its second worktree and the app's profile folder show in the sidebar, tab titles, the shell prompt
// and settings; mkdtemp's random suffix and the worktree's random UUID would make every run's shots differ. The
// fixed names keep the random ones' lengths: main01 in the runner, work01.. in a worker.
const FIXED_PREFIXES = ['orca-e2e-repo-', 'orca-e2e-userdata-', 'orca-e2e-restart-']
const randomMkdtemp = fs.mkdtempSync
const randomUuid = crypto.randomUUID
const role = process.env.TEST_WORKER_INDEX === undefined ? 'main' : 'work'
const made = new Map<string, number>()
let worktrees = 0

function fixedMkdtemp(prefix: string, options?: fs.EncodingOption): string {
  const base = path.basename(prefix)
  if (!FIXED_PREFIXES.includes(base)) {
    return randomMkdtemp(prefix, options)
  }
  const count = (made.get(base) ?? 0) + 1
  made.set(base, count)
  const dir = `${prefix}${role}${String(count).padStart(2, '0')}`
  fs.rmSync(dir, { recursive: true, force: true })
  fs.mkdirSync(dir)
  return dir
}

// Only seedTestRepository's call names a folder (orca-e2e-worktree-<uuid> beside the repo); other callers keep real ids.
function fixedWorktreeUuid(
  options?: crypto.RandomUUIDOptions
): `${string}-${string}-${string}-${string}-${string}` {
  if (!new Error().stack?.includes('global-setup')) {
    return randomUuid(options)
  }
  worktrees += 1
  const id = `00000000-0000-4000-8000-${role}${String(worktrees).padStart(8, '0')}`
  fs.rmSync(path.join(fs.realpathSync(os.tmpdir()), `orca-e2e-worktree-${id}`), {
    recursive: true,
    force: true
  })
  return id
}

Object.assign(fs, { mkdtempSync: fixedMkdtemp })
Object.assign(crypto, { randomUUID: fixedWorktreeUuid })
syncBuiltinESMExports()
