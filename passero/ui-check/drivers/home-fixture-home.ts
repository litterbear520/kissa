import fs from 'node:fs'
import path from 'node:path'
import type { Page } from '@stablyai/playwright-test'
import { work } from './home-stubs'
import type { HomeProbe } from './home-fixture'

/** A Home folder for the seeded Projects and the files their panels list, so settings save and files open as they do
 *  for a real Home. Its records name no
 *  real workspace: the feed finds no Lead to read and adopts no folder, so the seeded items stay as they are. */
export async function openFixtureHome(page: Page): Promise<void> {
  const home = path.join(work, 'home')
  for (const [dir, name] of [
    ['', 'Home'],
    ['router', 'Router'],
    ['projects/p1', 'cst-ros 语音评估'],
    ['projects/p2', 'Passero 开发']
  ]) {
    fs.mkdirSync(path.join(home, dir), { recursive: true })
    fs.writeFileSync(path.join(home, dir, 'AGENTS.md'), `# ${name}\n`)
    if (dir) {
      fs.mkdirSync(path.join(home, dir, 'memory'), { recursive: true })
      fs.writeFileSync(path.join(home, dir, 'memory', 'MEMORY.md'), '# Memory\n')
    }
  }
  const files = await page.evaluate(() => {
    const h: HomeProbe = Reflect.get(window, '__passeroHome')
    const s = h.store.getState()
    return [
      ...(s.router?.files ?? []).map((f) => `router/${f.name}`),
      ...s.projects.flatMap((p) => p.files.map((f) => `projects/${p.id}/files/${f.name}`))
    ]
  })
  for (const file of files) {
    const at = path.join(home, file)
    if (file.endsWith('/')) {
      fs.mkdirSync(at, { recursive: true })
    } else {
      fs.mkdirSync(path.dirname(at), { recursive: true })
      fs.writeFileSync(at, '')
    }
  }
  await page.evaluate(async (dir) => {
    type Backend = {
      blankProject: () => object
      currentRecord: () => object
      openHomeRecord: (path: string, record: object) => void
    }
    const h: HomeProbe & { backend: () => Promise<Backend> } = Reflect.get(window, '__passeroHome')
    const b = await h.backend()
    const projects = Object.fromEntries(
      h.store.getState().projects.map((p) => [
        p.id,
        {
          ...b.blankProject(),
          workspaceId: `fixture-lead-${p.id}`,
          address: `fixture-lead-${p.id}`,
          launch: p.lead,
          worker: p.worker,
          glyph: p.glyph,
          pinned: p.pinned,
          archived: p.archived
        }
      ])
    )
    b.openHomeRecord(dir, { ...b.currentRecord(), projects })
  }, home)
}
