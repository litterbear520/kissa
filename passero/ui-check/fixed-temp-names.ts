import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import path from 'node:path'

// The e2e repo's folder name shows in the sidebar, tab titles and the shell prompt; mkdtemp's random suffix
// would make every run's shots differ. Same length as mkdtemp's suffix: main01 in the runner, work01.. in a worker.
const REPO_PREFIX = 'orca-e2e-repo-'
const randomMkdtemp = fs.mkdtempSync
let made = 0

function fixedMkdtemp(prefix: string, options?: fs.EncodingOption): string {
  if (path.basename(prefix) !== REPO_PREFIX) {
    return randomMkdtemp(prefix, options)
  }
  made += 1
  const role = process.env.TEST_WORKER_INDEX === undefined ? 'main' : 'work'
  const dir = `${prefix}${role}${String(made).padStart(2, '0')}`
  fs.rmSync(dir, { recursive: true, force: true })
  fs.mkdirSync(dir)
  return dir
}

Object.assign(fs, { mkdtempSync: fixedMkdtemp })
syncBuiltinESMExports()
