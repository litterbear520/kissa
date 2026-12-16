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
/** Index of the first control to click: score.sh resumes a screen in a fresh app after a click it cannot undo. */
const FROM_SIG = process.env.AUDIT_FROM_SIG || null
/** Which run of this screen this is: 0, or 1 when score.sh resumed it in a fresh app. Only one resume per screen. */
const PART = Number(process.env.AUDIT_PART ?? 0)
const MAX_PART = 1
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
  restoreScroll: () => void
  formSubmit: (sig: string) => string | null
  sidebarScroll: (away: boolean) => { key: string; top: number }[]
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
    await page.evaluate(async () => {
      window.__store!.getState().setRightSidebarOpen?.(true)
      // Upstream's one-time "match Claude Code's theme" toast pops up at a random moment and would read as an action.
      await window.__store!.getState().updateSettings({ claudeCodeThemeSyncOffer: 'settled' })
    })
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
    const base = { name: target.name, part: PART, audit: !!target.audit, invokeHooked }
    try {
      const result = reached ? await auditScreen(c, target, electronApp) : { missing: true }
      write({ ...base, ...result, seconds: Math.round((Date.now() - t0) / 1000) })
    } finally {
      await releaseMain(electronApp).catch(() => undefined)
    }
  })
}

function write(result: { name: string; part: number } & Record<string, unknown>): void {
  fs.mkdirSync(OUT, { recursive: true })
  fs.writeFileSync(
    path.join(OUT, `${result.name}@${result.part}.json`),
    JSON.stringify(result, null, 1)
  )
}

const NEUTRAL = { x: 720, y: 880 }

type Seen = Observed & { main: string[] }
const changed = (s: Seen) =>
  s.domCount > 0 ||
  s.keys.length > 0 ||
  s.main.length > 0 ||
  s.overlays[0] !== s.overlays[1] ||
  s.url[0] !== s.url[1]
/** Only DOM changes or IPC calls: no overlay, URL, native or store change to back them up. */
const weak = (s: Seen) =>
  s.overlays[0] === s.overlays[1] &&
  s.url[0] === s.url[1] &&
  s.keys.length === 0 &&
  !s.main.some((m) => m.startsWith('native:')) &&
  (s.domCount > 0 || s.main.some((m) => m !== 'ipc:pty:ackData'))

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
    await page.evaluate(() => globalThis.__audit.restoreScroll())
    await page.waitForTimeout(500)
  }

  // A text field gets "zz" and then Tab, so a field that saves when it loses focus shows that save. The commit button
  // of its dialog or decision dock, if any, is noted while the text is in.
  const operate = async (sig: string, at: Control) => {
    await page.mouse.move(at.x, at.y)
    await page.waitForTimeout(HOVER_MS)
    let form: string | null = null
    const seen = await watch(sig, async () => {
      await page.mouse.click(at.x, at.y)
      if (at.kind === 'type') {
        await page.keyboard.type('zz')
        form = await page.evaluate((s) => globalThis.__audit.formSubmit(s), sig)
        await page.keyboard.press('Tab')
      }
    })
    if (at.kind === 'type') {
      await page.mouse.click(at.x, at.y)
      await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A')
      await page.keyboard.press('Backspace')
    }
    return { ...seen, form }
  }
  // Same-run evidence that an upstream control acts in another state (thresholds.mjs STATE_DEPENDENT decides).
  const evidence = async (ctl: Control) => {
    const gesture = /^显示当前项$/.test(ctl.name)
      ? 'reveal'
      : ctl.name.startsWith('编辑窗格标题：')
        ? 'dblclick'
        : null
    if (!gesture || !(await restore())) {
      return null
    }
    const at = (await list()).list.find((x) => x.sig === ctl.sig)
    if (!at) {
      return null
    }
    if (gesture === 'dblclick') {
      return { gesture, seen: await watch(ctl.sig, () => page.mouse.dblclick(at.x, at.y)) }
    }
    const before = await page.evaluate(() => globalThis.__audit.sidebarScroll(true))
    await page.waitForTimeout(300)
    await page.mouse.click(at.x, at.y)
    await page.waitForTimeout(WATCH_MS)
    return {
      gesture,
      before,
      after: await page.evaluate(() => globalThis.__audit.sidebarScroll(false))
    }
  }

  // Upstream's theme toast can still be on screen from before the setting landed: answer it before looking.
  const decline = page.getByRole('button', { name: /^(不用了|No thanks)$/ })
  if ((await decline.count()) > 0) {
    await decline
      .first()
      .click({ timeout: 1000 })
      .catch(() => undefined)
    await page.waitForTimeout(800)
  }
  await page.evaluate(PROBE)
  const unserializable = await page.evaluate(() => globalThis.__audit.snapshot())
  const text = await page.evaluate(() => globalThis.__audit.textScan())
  // Three idle watches (before, halfway, after the clicks): what changes in them is the screen's own noise.
  const idles = [await watch(null, async () => {})]
  const first = await list()
  const controls: unknown[] = []
  // A resumed run starts at the control the first run could not get back to, found by identity, not position.
  const found = FROM_SIG == null ? 0 : first.list.findIndex((x) => x.sig === FROM_SIG)
  const FROM = found < 0 ? first.list.length : found
  if (found < 0 && FROM_SIG != null) {
    controls.push({ sig: FROM_SIG, name: FROM_SIG, role: FROM_SIG.split('|')[0], lost: true })
  }
  const middle = Math.max(FROM, Math.floor(first.list.length / 2))
  let dirty = FROM > 0
  // When a click leaves the screen unrestorable (a delete, say), this run stops there and score.sh starts a fresh
  // app at that control (resumeAt). Past that one resume, a control that cannot be found again is lost.
  let resumeAt: string | null = null
  const restore = async () => {
    try {
      await reset()
      return true
    } catch {
      return false
    }
  }
  for (const [i, ctl] of first.list.entries()) {
    if (i < FROM) {
      continue
    }
    if (i === middle && (await restore())) {
      idles.push(await watch(null, async () => {}))
      dirty = false
    }
    let now =
      !dirty || (await restore()) ? (await list()).list.find((x) => x.sig === ctl.sig) : undefined
    if (!now && (await restore())) {
      // One slower second try: some screens take longer to settle after a restore.
      await page.waitForTimeout(1500)
      now = (await list()).list.find((x) => x.sig === ctl.sig)
    }
    if (!now) {
      if (i > FROM && PART < MAX_PART) {
        resumeAt = ctl.sig
        break
      }
      controls.push({ ...ctl, lost: true })
      dirty = true
      continue
    }
    const seen = await operate(ctl.sig, now)
    // Evidence from DOM or IPC alone may be background noise that happened to land in the window: such a control is
    // used once more from a restored screen, and the scorer keeps only what both uses showed.
    let again: Awaited<ReturnType<typeof operate>> | null = null
    if (weak(seen) && (await restore())) {
      const twin = (await list()).list.find((x) => x.sig === ctl.sig)
      again = twin ? await operate(ctl.sig, twin) : null
    }
    const shown = await evidence(ctl)
    controls.push({ ...ctl, index: i, seen, again, evidence: shown })
    dirty = again !== null || shown !== null || now.kind === 'type' || changed(seen)
  }
  if (resumeAt == null && (await restore())) {
    idles.push(await watch(null, async () => {}))
  }
  const idle = {
    domAt: Object.assign({}, ...idles.map((w) => w.domAt)),
    keys: [...new Set(idles.flatMap((w) => w.keys))],
    main: [...new Set(idles.flatMap((w) => w.main))]
  }
  return {
    unserializable,
    text,
    idle,
    skipped: first.skipped,
    excluded: first.excluded,
    total: first.list.length,
    resumeAt,
    controls
  }
}
