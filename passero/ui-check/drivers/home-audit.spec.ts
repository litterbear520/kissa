import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { test } from './fixture'
import { HOME_APP_OPTIONS, seedHome } from './home-fixture'
import { SCREENS, type Screen, type ScreenContext } from './home-screens'
import { instrumentMain, releaseMain, startMainLog, stopMainLog } from './audit-main'

// Raw observations for checks 2 and 3 (passero/ui-check/score); the rules that judge them live there, not here.
const OUT = process.env.AUDIT_OUT ?? path.join(os.tmpdir(), 'home-audit')
const PROBE = fs.readFileSync(
  path.join(process.cwd(), 'passero/ui-check/score/page-probe.js'),
  'utf8'
)
const HOVER_MS = 400
const WATCH_MS = 1500

type Control = {
  sig: string
  role: string
  name: string
  kind: 'click' | 'type'
  x: number
  y: number
}
type Observed = {
  dom: unknown[]
  domCount: number
  domAt: Record<string, number>
  keys: string[]
  overlays: [string, string]
  url: [string, string]
}
type Audit = {
  textScan: () => unknown[]
  controls: () => { list: Control[]; skipped: Record<string, number>; excluded: unknown[] }
  arm: (sig: string | null) => void
  disarm: () => Observed
  snapshot: () => number
  restore: () => void
}
declare global {
  var __audit: Audit
}

test.use(HOME_APP_OPTIONS)

async function settle(page: Page): Promise<void> {
  await page.mouse.move(720, 880)
  await page.waitForTimeout(1500)
  await page
    .getByRole('button', { name: /^(不用了|No thanks)$/ })
    .click({ timeout: 300 })
    .catch(() => undefined)
  await page.evaluate(() => {
    const s = window.__store!.getState()
    for (const repo of s.repos ?? []) {
      s.dismissSetupScriptPrompt?.(repo.id)
    }
  })
}

// One test per screen, each in its own run (score.sh): a fresh app reaches the screen the way home.spec.ts does, so
// what one screen's clicks leave behind never reaches the next.
for (const target of SCREENS) {
  test(`audit ${target.name}`, async ({ orcaPage: page, electronApp }) => {
    test.setTimeout(60 * 60_000)
    const c: ScreenContext = { page, ...(await seedHome(page, electronApp)) }
    await page.evaluate(() => window.__store!.getState().setRightSidebarOpen?.(true))
    for (const screen of SCREENS.slice(0, SCREENS.indexOf(target)).filter((s) => !s.audit)) {
      await screen.setup?.(c)
      await screen.view?.(c)
      await settle(page)
      await screen.leave?.(c)
    }
    const invokeHooked = await instrumentMain(electronApp)
    const t0 = Date.now()
    await target.setup?.(c)
    const reached = (await target.view?.(c)) !== false
    await settle(page)
    const base = { name: target.name, audit: !!target.audit, invokeHooked }
    try {
      const result = reached ? await auditScreen(c, target, electronApp) : { missing: true }
      write({ ...base, ...result, seconds: Math.round((Date.now() - t0) / 1000) })
    } finally {
      await releaseMain(electronApp).catch(() => undefined)
    }
  })
}

function write(result: { name: string } & Record<string, unknown>): void {
  fs.mkdirSync(OUT, { recursive: true })
  fs.writeFileSync(path.join(OUT, `${result.name}.json`), JSON.stringify(result, null, 1))
}

const NEUTRAL = { x: 720, y: 880 }

async function auditScreen(c: ScreenContext, screen: Screen, electronApp: ElectronApplication) {
  const { page } = c
  const watch = async (sig: string | null, act: () => Promise<void>) => {
    await page.evaluate((s) => globalThis.__audit.arm(s), sig)
    await startMainLog(electronApp)
    await act()
    await page.waitForTimeout(WATCH_MS)
    const seen = await page.evaluate(() => globalThis.__audit.disarm())
    return { ...seen, main: await stopMainLog(electronApp) }
  }
  // Controls are listed with the pointer parked at one spot, so hover-only controls come and go the same way.
  const list = async () => {
    await page.mouse.move(NEUTRAL.x, NEUTRAL.y)
    await page.waitForTimeout(150)
    return page.evaluate(() => globalThis.__audit.controls())
  }
  const reset = async () => {
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.())
    for (let i = 0; i < 2; i++) {
      await page.keyboard.press('Escape')
      await page.waitForTimeout(150)
    }
    await page.evaluate(PROBE)
    await page.evaluate(() => globalThis.__audit.restore())
    await page.waitForTimeout(300)
    await screen.view?.(c)
    await page.waitForTimeout(500)
  }

  await page.evaluate(PROBE)
  const unserializable = await page.evaluate(() => globalThis.__audit.snapshot())
  const text = await page.evaluate(() => globalThis.__audit.textScan())
  // Three idle watches (before, halfway, after the clicks): what changes in them is the screen's own noise.
  const idles = [await watch(null, async () => {})]
  const first = await list()
  const controls: unknown[] = []
  let dirty = false
  for (const [i, ctl] of first.list.entries()) {
    if (i === Math.floor(first.list.length / 2)) {
      await reset()
      idles.push(await watch(null, async () => {}))
      dirty = false
    }
    if (dirty) {
      await reset()
    }
    const now = (await list()).list.find((x) => x.sig === ctl.sig)
    if (!now) {
      controls.push({ ...ctl, lost: true })
      dirty = true
      continue
    }
    await page.mouse.move(now.x, now.y)
    await page.waitForTimeout(HOVER_MS)
    const seen = await watch(ctl.sig, async () => {
      await page.mouse.click(now.x, now.y)
      if (now.kind === 'type') {
        await page.keyboard.type('zz')
      }
    })
    if (now.kind === 'type') {
      await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A')
      await page.keyboard.press('Backspace')
    }
    controls.push({ ...ctl, seen })
    dirty =
      now.kind === 'type' ||
      seen.domCount > 0 ||
      seen.keys.length > 0 ||
      seen.main.length > 0 ||
      seen.overlays[0] !== seen.overlays[1] ||
      seen.url[0] !== seen.url[1]
  }
  await reset()
  idles.push(await watch(null, async () => {}))
  const idle = {
    domAt: Object.assign({}, ...idles.map((w) => w.domAt)),
    keys: [...new Set(idles.flatMap((w) => w.keys))],
    main: [...new Set(idles.flatMap((w) => w.main))]
  }
  return { unserializable, text, idle, skipped: first.skipped, excluded: first.excluded, controls }
}
