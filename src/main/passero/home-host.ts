import { ipcMain } from 'electron'
import { lstat, mkdir, realpath, symlink } from 'node:fs/promises'
import path from 'node:path'
import { isFullTrustRendererSender } from '../ipc/renderer-requests/main-renderer-sender-trust'
import {
  execLocalPreflightCommandOrThrow,
  findRunnableLocalCommand
} from '../ipc/preflight/preflight-command-exec'
import type { PasseroSkillsLink } from '../../shared/passero/home-host'

const exists = (p: string): Promise<boolean> =>
  lstat(p).then(
    () => true,
    () => false
  )

/** The agent's own `--version` answer, or null when it is not installed or says nothing. */
async function agentVersion(agent: string): Promise<string | null> {
  if (!/^[a-z][a-z0-9-]*$/.test(agent)) {
    return null
  }
  const found = await findRunnableLocalCommand(agent)
  if (found.status !== 'available') {
    return null
  }
  const out = await execLocalPreflightCommandOrThrow(found.binary, ['--version']).catch(() => null)
  return out ? (/\d+\.\d+\.\d+/.exec(String(out.stdout))?.[0] ?? null) : null
}

/** Each `name` file in the folders above `dir`, nearest first. */
async function filesAbove(dir: string, name: string): Promise<string[]> {
  const found: string[] = []
  for (let at = path.dirname(path.resolve(dir)); ; at = path.dirname(at)) {
    if (await exists(path.join(at, name))) {
      found.push(path.join(at, name))
    }
    if (path.dirname(at) === at) {
      return found
    }
  }
}

/** `<home>/.agents/skills`, and `<home>/.claude/skills` linking to it (a junction on Windows). */
async function linkSharedSkills(home: string): Promise<PasseroSkillsLink> {
  const shared = path.join(home, '.agents', 'skills')
  const link = path.join(home, '.claude', 'skills')
  await mkdir(shared, { recursive: true })
  if (await exists(link)) {
    const [to, want] = await Promise.all([realpath(link).catch(() => null), realpath(shared)])
    return to === want ? { linked: true } : { linked: false, reason: `${link} already exists` }
  }
  await mkdir(path.dirname(link), { recursive: true })
  try {
    await (process.platform === 'win32'
      ? symlink(shared, link, 'junction')
      : symlink(path.join('..', '.agents', 'skills'), link, 'dir'))
    return { linked: true }
  } catch (error) {
    return { linked: false, reason: error instanceof Error ? error.message : String(error) }
  }
}

/** What a Home needs from this machine that the renderer's file bridge does not reach: folders above
 *  a repo, a link, an agent's version. */
export function registerPasseroHomeHost(): void {
  ipcMain.handle('passero:agentVersion', (event, agent: string) =>
    isFullTrustRendererSender(event.sender) ? agentVersion(agent) : null
  )
  ipcMain.handle('passero:filesAbove', (event, dir: string, name: string) =>
    isFullTrustRendererSender(event.sender) && /^[\w.-]+$/.test(name) ? filesAbove(dir, name) : []
  )
  ipcMain.handle('passero:linkSharedSkills', (event, home: string) =>
    isFullTrustRendererSender(event.sender)
      ? linkSharedSkills(home)
      : { linked: false, reason: 'not allowed' }
  )
}
