// UI check driver 09: shoots the tab bar top right and status bar states into SHOT_DIR (run by ../shoot.sh).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { test } from './fixture'
import {
  ensureTerminalVisible,
  waitForActiveWorktree,
  waitForSessionReady
} from '../../../tests/e2e/desktop/renderer-probes/store'
import { claimNewWindow } from '../../../tests/e2e/golden-journeys/multi-window/multi-window-golden-steps'
import { capture } from './capture'
import type { ActiveRightSidebarTab } from '../../../src/shared/ui-chrome/ui-chrome-types'
import type {
  ProviderRateLimits,
  RateLimitWindow
} from '../../../src/shared/agent-usage/rate-limits/rate-limit-types'
import { findPageByWindowKey } from '../../../tests/e2e/golden-journeys/multi-window/multi-window-golden-assertions'

const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'ui-shots-09')
const PREFIX = process.env.SHOT_PREFIX ?? 'passero'

// Usage chips show only for agents found on PATH; these stand in for claude and codex, which CI does not have.
const stubDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-shots-09-bin-'))
for (const name of ['claude', 'codex']) {
  fs.writeFileSync(
    path.join(stubDir, name),
    '#!/bin/sh\n[ "$1" = --version ] && echo 1.0.0 && exit 0\nsleep 600\n',
    { mode: 0o755 }
  )
}

test.use({
  launchEnv: { PATH: [stubDir, process.env.PATH ?? ''].join(path.delimiter) },
  orcaAppExtraArgs: ['--force-color-profile=srgb'],
  screenshot: 'off',
  trace: 'off'
})

const notes: string[] = []
function note(line: string): void {
  notes.push(line)
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  fs.appendFileSync(path.join(SHOT_DIR, 'notes.txt'), `${line}\n`)
}

async function sizeWindow(app: ElectronApplication, w = 1440, h = 900): Promise<void> {
  await app.evaluate(
    ({ BrowserWindow }, size) => {
      for (const win of BrowserWindow.getAllWindows()) {
        win.setContentSize(size.w, size.h)
      }
    },
    { w, h }
  )
}

async function shot(page: Page, name: string): Promise<void> {
  await page.mouse.move(700, 450)
  await page.waitForTimeout(700)
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  await capture(page, { path: path.join(SHOT_DIR, `${PREFIX}-${name}.png`), scale: 'css' })
}

async function setTheme(page: Page, theme: 'dark' | 'light'): Promise<void> {
  await page.evaluate(async (t) => {
    await window.__store!.getState().updateSettings({ theme: t })
  }, theme)
  await page.waitForTimeout(400)
}

async function escape(page: Page): Promise<void> {
  await page.keyboard.press('Escape')
  await page.waitForTimeout(250)
}

async function setRsb(page: Page, open: boolean, tab?: ActiveRightSidebarTab): Promise<void> {
  await page.evaluate(
    ({ open, tab }) => {
      const s = window.__store!.getState()
      if (tab) {
        s.setRightSidebarTab(tab)
      }
      s.setRightSidebarOpen(open)
    },
    { open, tab }
  )
  await page.waitForTimeout(600)
}

const DETAILS = /^(Details|详情)$/
const TOGGLE = /^(Toggle right sidebar|切换右侧边栏)$/

async function clickDetails(page: Page): Promise<void> {
  await page.getByRole('button', { name: DETAILS }).first().click({ force: true })
  await page.waitForTimeout(1200)
}

const crop = async (
  page: Page,
  name: string,
  clip: { x: number; y: number; width: number; height: number }
): Promise<void> => {
  await capture(page, { path: path.join(SHOT_DIR, `${PREFIX}-${name}.png`), scale: 'css', clip })
}

const buttonsIn = (page: Page, selector: string): Promise<string> =>
  page.evaluate((sel) => {
    return [...document.querySelectorAll(sel)]
      .flatMap((root) => [...root.querySelectorAll<HTMLElement>('button,[role="button"]')])
      .filter((el) => el.checkVisibility?.() !== false && el.getBoundingClientRect().width > 0)
      .map((el) => {
        const r = el.getBoundingClientRect()
        const label = el.getAttribute('aria-label') ?? el.innerText.trim().replace(/\s+/g, ' ')
        return `${label}@${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`
      })
      .join(' | ')
  }, selector)

// Every visible button in the top 40 px right of x=1000: label@x,y wxh.
const topRight = (page: Page): Promise<string> =>
  page.evaluate(() =>
    [...document.querySelectorAll('button')]
      .filter((el) => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.y < 40 && r.x > 1000 && el.checkVisibility?.() !== false
      })
      .map((el) => {
        const r = el.getBoundingClientRect()
        return `${el.getAttribute('aria-label') ?? el.innerText.trim()}@${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`
      })
      .join(' | ')
  )
const topLeft = (page: Page): Promise<string> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('button, .titlebar-app-name')]
      .filter((el) => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.y < 36 && r.x < 280 && el.checkVisibility?.() !== false
      })
      .map((el) => `${el.getAttribute('aria-label') ?? el.innerText.trim()}`)
      .join(' | ')
  )
const statusText = (page: Page): Promise<string> =>
  page.evaluate(
    () =>
      document
        .querySelector<HTMLElement>('[data-orca-status-bar]')
        ?.innerText.replace(/\s+/g, ' ') ?? 'missing'
  )

const NOW = Date.now()
const HOUR = 3_600_000
const win = (usedPercent: number, windowMinutes: number, ms: number): RateLimitWindow => ({
  usedPercent,
  windowMinutes,
  resetsAt: NOW + ms,
  resetDescription: null
})
const prov = (
  provider: ProviderRateLimits['provider'],
  windows: Partial<Pick<ProviderRateLimits, 'session' | 'weekly'>>
): ProviderRateLimits => ({
  provider,
  session: null,
  weekly: null,
  updatedAt: NOW - 30_000,
  error: null,
  status: 'ok',
  ...windows
})

async function seedUsage(page: Page): Promise<void> {
  await page.evaluate(
    (limits) => {
      const s = window.__store!
      s.setState({ rateLimits: { ...s.getState().rateLimits, ...limits } })
    },
    {
      claude: prov('claude', {
        session: win(7, 300, 3 * HOUR),
        weekly: win(31, 10_080, 90 * HOUR)
      }),
      codex: prov('codex', { session: win(8, 300, 2 * HOUR), weekly: win(12, 10_080, 100 * HOUR) })
    }
  )
  await page.waitForTimeout(800)
}

test('ui shots 09', async ({ orcaPage: page, electronApp }) => {
  test.setTimeout(400_000)
  await sizeWindow(electronApp)
  await waitForActiveWorktree(page)
  await ensureTerminalVisible(page)
  await setTheme(page, 'dark')
  await page.waitForTimeout(1500)
  await shot(page, 'main')
  await crop(page, 'top-right', { x: 1040, y: 0, width: 400, height: 48 })
  await crop(page, 'top-left', { x: 0, y: 0, width: 300, height: 48 })
  await crop(page, 'status-empty', { x: 0, y: 860, width: 1440, height: 40 })
  note(
    `pane ⋯ visible box: ${await page.evaluate(() => {
      const b = document.querySelector('[data-pane-actions-menu-trigger]')
      const row = b?.closest('.overflow-hidden')
      if (!b || !row) {
        return 'missing'
      }
      const r = b.getBoundingClientRect()
      const c = row.getBoundingClientRect()
      return `button ${Math.round(r.y)}..${Math.round(r.bottom)} clip ${Math.round(c.y)}..${Math.round(c.bottom)}`
    })}`
  )
  note(`main top-right: ${await topRight(page)}`)
  note(`main top-left: ${await topLeft(page)}`)
  note(
    `icon widths: ${await page.evaluate(() =>
      ['详情', '切换右侧边栏', '窗格操作']
        .map((l) => {
          const b = document.querySelector(`button[aria-label="${l}"]`)
          const svg = b?.querySelector('svg')
          return b && svg
            ? `${l} button ${Math.round(b.getBoundingClientRect().width)} svg ${Math.round(svg.getBoundingClientRect().width)} padding ${getComputedStyle(b).padding}`
            : `${l} missing`
        })
        .join(' | ')
    )}`
  )
  note(`status bar buttons: ${await buttonsIn(page, '[data-orca-status-bar]')}`)
  note(`status bar text: ${await statusText(page)}`)

  // Usage readings for two providers, and the floating terminal button moved into the status bar.
  await seedUsage(page)
  await page.evaluate(() =>
    window.__store!.getState().updateSettings({ floatingTerminalTriggerLocation: 'status-bar' })
  )
  await page.waitForTimeout(800)
  await seedUsage(page)
  await shot(page, 'status-usage')
  await crop(page, 'status', { x: 0, y: 860, width: 1440, height: 40 })
  note(`status bar with usage, text: ${await statusText(page)}`)
  note(`status bar with usage, buttons: ${await buttonsIn(page, '[data-orca-status-bar]')}`)
  note(
    `usage chip titles: ${await page.evaluate(() => [...document.querySelectorAll('[data-usage-trigger] [title]')].map((el) => el.getAttribute('title')).join(' / '))}`
  )
  note(
    `usage button title (compact): ${await page.locator('[data-usage-trigger]').getAttribute('title')}`
  )
  await page.evaluate(() => window.__store!.getState().setStatusBarUsageMode('verbose'))
  await page.waitForTimeout(800)
  await seedUsage(page)
  await crop(page, 'status-verbose', { x: 0, y: 860, width: 1440, height: 40 })
  note(
    `verbose: bar text ${await statusText(page)}; chip titles ${await page.evaluate(() => [...document.querySelectorAll('[data-usage-trigger] [title]')].map((el) => el.getAttribute('title')).join(' / ') || 'none')}; button title ${await page.locator('[data-usage-trigger]').getAttribute('title')}`
  )
  await page.evaluate(() => window.__store!.getState().setStatusBarUsageMode('compact'))
  await page.waitForTimeout(600)
  await page.locator('[data-usage-trigger]').click({ force: true })
  await page.waitForTimeout(800)
  await shot(page, 'usage-menu')
  await escape(page)
  await page.evaluate(() =>
    window.__store!.getState().updateSettings({
      floatingTerminalTriggerLocation: 'floating-button'
    })
  )

  await page
    .getByRole('button', { name: /^(Pane Actions|窗格操作)$/ })
    .first()
    .click({ force: true })
  await page.waitForTimeout(700)
  await shot(page, 'pane-menu')
  note(`pane menu items: ${(await page.getByRole('menuitem').allInnerTexts()).join(' / ')}`)
  await escape(page)
  // A saved quick command takes ⋯'s place in a single group (upstream rule).
  await page.evaluate(() =>
    window.__store!.getState().updateSettings({
      terminalQuickCommands: [
        {
          id: 'e2e-command',
          label: 'Check formatting',
          command: 'npm run format:check',
          appendEnter: false,
          scope: { type: 'global' }
        }
      ]
    })
  )
  await page.waitForTimeout(1200)
  await shot(page, 'quick-commands')
  await crop(page, 'top-right-quick-commands', { x: 1040, y: 0, width: 400, height: 48 })
  note(`with a quick command, top-right: ${await topRight(page)}`)
  await page
    .locator('[data-quick-commands-trigger]')
    .first()
    .evaluate((el) => {
      const previous = el.previousElementSibling
      if (previous instanceof HTMLElement) {
        previous.focus()
      }
    })
  await page.waitForTimeout(1200)
  note(
    `run button tooltip: ${await page
      .locator('[role="tooltip"]')
      .first()
      .innerText()
      .then((t) => t.replace(/\s+/g, ' '))
      .catch(() => 'none')}`
  )
  await crop(page, 'quick-command-tooltip', { x: 1040, y: 0, width: 400, height: 90 })
  await page.evaluate(() => {
    const active = document.activeElement
    if (active instanceof HTMLElement) {
      active.blur()
    }
  })
  await page.locator('[data-quick-commands-trigger]').first().click({ force: true })
  await page.waitForTimeout(900)
  await shot(page, 'quick-commands-menu')
  note(
    `quick command menu text: ${await page
      .locator('[role="menu"]')
      .first()
      .innerText()
      .then((s) => s.replace(/\s+/g, ' '))
      .catch(() => 'none')}`
  )
  await escape(page)

  // A split group: quick commands and ⋯ both show, and ⋯ offers Close split pane.
  await page.evaluate(() => {
    const s = window.__store!.getState()
    const id = s.activeWorktreeId!
    const gid = s.activeGroupIdByWorktree[id] ?? s.groupsByWorktree[id]?.[0]?.id
    const right = s.createEmptySplitGroup(id, gid!, 'right')
    if (right) {
      s.createTab(id, right, undefined, { activate: true })
    }
  })
  await page.waitForTimeout(1500)
  await shot(page, 'split')
  await crop(page, 'top-right-split', { x: 1040, y: 0, width: 400, height: 48 })
  note(`split, top-right: ${await topRight(page)}`)
  await page
    .getByRole('button', { name: /^(Pane Actions|窗格操作)$/ })
    .last()
    .click({ force: true })
  await page.waitForTimeout(700)
  await shot(page, 'split-pane-menu')
  note(`split pane menu items: ${(await page.getByRole('menuitem').allInnerTexts()).join(' / ')}`)
  await escape(page)

  await page.getByRole('button', { name: TOGGLE }).first().click({ force: true })
  await page.waitForTimeout(1200)
  await setRsb(page, true, 'explorer')
  await shot(page, 'sidebar-open')
  await crop(page, 'top-right-sidebar-open', { x: 1040, y: 0, width: 400, height: 48 })
  note(`sidebar open, top-right: ${await topRight(page)}`)
  await clickDetails(page)
  await shot(page, 'details')
  note(`details, top-right: ${await topRight(page)}`)
  await setRsb(page, false)

  // A page that is not a workspace: settings.
  await page.evaluate(() => window.__store!.getState().setActiveView('settings'))
  await page.waitForTimeout(1200)
  await shot(page, 'settings')
  note(`settings top-right: ${await topRight(page)}`)
  const appName = page.getByText(/^(Show Titlebar App Name|显示标题栏应用名称)$/)
  note(`app name setting rows: ${await appName.count()}`)
  await page.evaluate(() => window.__store!.getState().setActiveView('terminal'))
  await page.waitForTimeout(800)
  await page.evaluate(() =>
    window.__store!.getState().updateSettings({ showTitlebarAppName: true })
  )
  await page.waitForTimeout(800)
  await crop(page, 'top-left-app-name-on', { x: 0, y: 0, width: 300, height: 48 })
  note(`app name setting on, top-left: ${await topLeft(page)}`)
  await page.evaluate(() =>
    window.__store!.getState().updateSettings({ showTitlebarAppName: false })
  )
  await page.waitForTimeout(800)
  note(`app name setting off again, top-left: ${await topLeft(page)}`)

  await setTheme(page, 'light')
  await page.waitForTimeout(1500)
  await seedUsage(page)
  await shot(page, 'light-main')
  await setTheme(page, 'dark')

  // A workspace popped out into its own window.
  const wtId = await page.evaluate(() => window.__store!.getState().activeWorktreeId!)
  const key = await claimNewWindow(page, { kind: 'workspace', hostId: 'local', workspaceKey: wtId })
  const ws = await findPageByWindowKey(electronApp, key)
  await ws.waitForLoadState('domcontentloaded')
  await waitForSessionReady(ws)
  await electronApp.evaluate(({ BrowserWindow }) => {
    for (const w of BrowserWindow.getAllWindows()) {
      w.setContentSize(1280, 800)
    }
  })
  await ws.waitForTimeout(2000)
  await shot(ws, 'workspace-window')
  note(`workspace window top-right: ${await topRight(ws)}`)
})
