// UI check driver 07: shoots the right sidebar states into SHOT_DIR (run by ../shoot.sh).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { steadyApp, test } from './fixture'
import { expect } from '@stablyai/playwright-test'
import {
  ensureTerminalVisible,
  waitForActiveWorktree,
  waitForSessionReady
} from '../../../tests/e2e/desktop/renderer-probes/store'
import {
  attachRepoAndOpenTerminal,
  createRestartSession
} from '../../../tests/e2e/desktop/electron-fixtures/orca-restart'
import { createSeededTestRepo } from '../../../tests/e2e/workspaces/repository-fixtures/seeded-test-repo'
import { cleanupTestRepository } from '../../../tests/e2e/global-teardown'
import { claimNewWindow } from '../../../tests/e2e/golden-journeys/multi-window/multi-window-golden-steps'
import { findPageByWindowKey } from '../../../tests/e2e/golden-journeys/multi-window/multi-window-golden-assertions'
import { capture } from './capture'
import type { ActiveRightSidebarTab } from '../../../src/shared/ui-chrome/ui-chrome-types'

const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'ui-shots-07')
const PREFIX = process.env.SHOT_PREFIX ?? 'passero'
const PLUGINS = ['hello-orca', 'hello-components'].map((id) =>
  path.join(process.cwd(), 'examples', 'plugins', id)
)

test.use({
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

async function boxOf(page: Page, selector: string): Promise<string> {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel)
    if (!el) {
      return 'missing'
    }
    const r = el.getBoundingClientRect()
    return `x=${Math.round(r.x)} y=${Math.round(r.y)} w=${Math.round(r.width)} h=${Math.round(r.height)}`
  }, selector)
}

async function installPlugins(page: Page): Promise<string[]> {
  return page.evaluate(async (paths) => {
    const s = window.__store!.getState()
    await s.updateSettings({ pluginSystemEnabled: true })
    const keys: string[] = []
    for (const p of paths) {
      const r = await window.api.plugins.install({ kind: 'local-path', path: p })
      if (!r.ok) {
        keys.push(`error:${r.error}`)
        continue
      }
      await window.api.plugins.consent({
        pluginKey: r.pluginKey,
        reviewedFingerprint: r.consentFingerprint,
        decision: 'approve'
      })
      await window.api.plugins.setEnabled({ pluginKey: r.pluginKey, enabled: true })
      keys.push(r.pluginKey)
    }
    return keys
  }, PLUGINS)
}

const MORE = /^(More sidebar tabs|更多侧边栏选项卡)$/
const stripIds = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll('[data-right-sidebar-panel-column] [data-activity-item-id]')]
      .filter((el) => el.tagName === 'BUTTON' && !el.closest('[role="menu"]'))
      .map((el) => el.getAttribute('data-activity-item-id') ?? '')
  )
const pinState = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const s = window.__store!.getState()
    let seen = 'unreadable'
    try {
      seen = localStorage.getItem('passero.rightSidebar.seenPluginTabs') ?? 'null'
    } catch {}
    return `open=${s.rightSidebarOpen} hidden=${JSON.stringify(s.activityBarHidden)} seen=${seen}`
  })

async function openMore(page: Page): Promise<void> {
  await page.getByRole('button', { name: MORE }).last().click({ force: true })
  await expect(page.getByRole('menu')).toBeVisible()
  await page.waitForTimeout(400)
}

test('ui shots 07', async ({ orcaPage: page, electronApp, testRepoPath }) => {
  test.setTimeout(300_000)
  await sizeWindow(electronApp)
  await waitForActiveWorktree(page)
  await ensureTerminalVisible(page)
  await setTheme(page, 'dark')
  note(`at start: ${await pinState(page)}`)

  // Two changed files, so Source Control has a count.
  fs.appendFileSync(path.join(testRepoPath, 'README.md'), '\nA changed line.\n')
  fs.writeFileSync(path.join(testRepoPath, 'notes.md'), '# Notes\n')
  await page.waitForTimeout(800)
  await shot(page, 'closed')
  note(`closed: rsb column ${await boxOf(page, '[data-right-sidebar-panel-column]')}`)

  await page
    .getByRole('button', { name: /^(Toggle right sidebar|切换右侧边栏)$/ })
    .first()
    .click({ force: true })
  await page.waitForTimeout(1500)
  note(`after clicking the tab bar toggle: ${await pinState(page)}`)
  await setRsb(page, true, 'explorer')
  await page.waitForTimeout(1500)
  await shot(page, 'explorer')
  note(
    `explorer: rsb column ${await boxOf(page, '[data-right-sidebar-panel-column]')} strip=${(await stripIds(page)).join(',')}`
  )

  await setRsb(page, true, 'source-control')
  await page.waitForTimeout(1500)
  await shot(page, 'changes')

  const firstTab = page
    .locator('[data-right-sidebar-panel-column] button[data-activity-item-id]')
    .first()
  await firstTab.click({ button: 'right', force: true })
  await page.waitForTimeout(500)
  await shot(page, 'tab-context-menu')
  await escape(page)

  await openMore(page)
  await shot(page, 'more-menu-no-plugins')
  await escape(page)

  const keys = await installPlugins(page)
  note(`plugins installed: ${keys.join(', ')}`)
  await page.waitForTimeout(2500)
  await setRsb(page, true, 'explorer')
  await shot(page, 'plugins-installed')
  note(`after install: strip=${(await stripIds(page)).join(',')} ${await pinState(page)}`)

  await openMore(page)
  await shot(page, 'more-menu')
  await page
    .getByRole('menuitem', { name: /Hello Orca/ })
    .first()
    .click({ force: true })
  await page.waitForTimeout(1500)
  await shot(page, 'plugin-pinned')
  note(
    `after pin: active=${await page.evaluate(() => window.__store!.getState().rightSidebarTab)} strip=${(await stripIds(page)).join(',')} ${await pinState(page)}`
  )

  await openMore(page)
  await shot(page, 'more-menu-pinned')
  const unpin = page
    .getByRole('menuitem', { name: /^(Remove from tab bar|从标签栏移除): Hello Orca/ })
    .first()
  await unpin.click({ force: true })
  await page.waitForTimeout(800)
  await escape(page)
  note(
    `after unpin: active=${await page.evaluate(() => window.__store!.getState().rightSidebarTab)} strip=${(await stripIds(page)).join(',')} ${await pinState(page)}`
  )

  await openMore(page)
  await page.getByRole('menuitem', { name: /^(Manage plugins…|管理插件…)$/ }).click({ force: true })
  await page.waitForTimeout(800)
  note(
    `manage plugins: activeView=${await page.evaluate(() => window.__store!.getState().activeView)}`
  )
  await page.evaluate(() => window.__store!.getState().setActiveView('terminal'))
  await page.waitForTimeout(800)

  await setTheme(page, 'light')
  await setRsb(page, true, 'source-control')
  await shot(page, 'light-changes')
  await openMore(page)
  await shot(page, 'light-more-menu')
  await escape(page)
  await setRsb(page, false)
  await shot(page, 'light-closed')
  await setTheme(page, 'dark')

  await sizeWindow(electronApp, 1280, 800)
  await setRsb(page, true, 'explorer')
  await shot(page, 'explorer-1280')

  // A workspace popped out into its own window (upstream 1.4.310): same strip, same toggle.
  await setRsb(page, false)
  const secondary = await page.evaluate(() => {
    const s = window.__store!.getState()
    const all = Object.values(s.worktreesByRepo).flat()
    return all.find((wt) => !wt.isMainWorktree)?.id ?? null
  })
  expect(secondary).toBeTruthy()
  const key = await claimNewWindow(page, {
    kind: 'workspace',
    hostId: 'local',
    workspaceKey: secondary!
  })
  const ws = await findPageByWindowKey(electronApp, key)
  await ws.waitForLoadState('domcontentloaded')
  await waitForSessionReady(ws)
  await electronApp.evaluate(({ BrowserWindow }) => {
    for (const w of BrowserWindow.getAllWindows()) {
      w.setContentSize(1280, 800)
    }
  })
  await ws.waitForTimeout(2000)
  await shot(ws, 'workspace-window-closed')
  note(`workspace window at start: ${await pinState(ws)}`)
  await ws
    .getByRole('button', { name: /^(Toggle right sidebar|切换右侧边栏)$/ })
    .first()
    .click({ force: true })
  await ws.waitForTimeout(1500)
  await shot(ws, 'workspace-window-open')
  note(
    `workspace window after toggle: ${await pinState(ws)} strip=${(await stripIds(ws)).join(',')}`
  )
  expect(await ws.evaluate(() => window.__store!.getState().rightSidebarOpen)).toBe(true)
})

test('ui 07 restart keeps pins and the open state', async (// oxlint-disable-next-line no-empty-pattern -- owns its launches
{}, testInfo) => {
  test.setTimeout(300_000)
  const repoPath = createSeededTestRepo({ publishPath: false })
  const session = createRestartSession(testInfo)
  let app: Awaited<ReturnType<typeof session.launch>>['app'] | undefined
  const open = (p: Page): Promise<boolean> =>
    p.evaluate(() => window.__store!.getState().rightSidebarOpen)
  const boot = async (): Promise<Page> => {
    const l = await session.launch()
    await steadyApp(l.app)
    app = l.app
    await waitForSessionReady(l.page)
    await waitForActiveWorktree(l.page).catch(() => {})
    await l.page.waitForTimeout(2500)
    return l.page
  }
  const quit = async (): Promise<void> => {
    await session.close(app!)
    app = undefined
  }
  try {
    const first = await session.launch()
    await steadyApp(first.app)
    app = first.app
    let p = first.page
    await waitForSessionReady(p)
    await attachRepoAndOpenTerminal(p, repoPath)
    await waitForActiveWorktree(p)
    await p.waitForTimeout(1500)
    note(`restart launch 1 (fresh profile): ${await pinState(p)}`)
    expect(await open(p)).toBe(false)
    await installPlugins(p)
    await p.waitForTimeout(2500)
    await setRsb(p, true, 'explorer')
    await openMore(p)
    await p
      .getByRole('menuitem', { name: /Hello Orca/ })
      .first()
      .click({ force: true })
    await p.waitForTimeout(1500)
    expect(await stripIds(p)).toContain('plugin:local.hello-orca/hello')
    // Make it a profile saved before the new default: sidebar open, no one-time marker.
    await p.evaluate(() => localStorage.removeItem('passero.rightSidebar.closedOnce'))
    note(`restart launch 1 before quit (open, marker removed): ${await pinState(p)}`)
    await quit()

    // Launch 2: the old profile gets closed once; pins survive.
    p = await boot()
    note(`restart launch 2 (old profile): ${await pinState(p)}`)
    expect(await open(p)).toBe(false)
    await setRsb(p, true, 'explorer')
    const strip2 = await stripIds(p)
    note(`restart launch 2 strip after opening: ${strip2.join(',')}`)
    expect(strip2).toContain('plugin:local.hello-orca/hello')
    expect(strip2).not.toContain('plugin:local.hello-components/todos')
    await quit()

    // Launch 3: the user's open choice is remembered from now on.
    p = await boot()
    note(`restart launch 3: ${await pinState(p)} strip=${(await stripIds(p)).join(',')}`)
    expect(await open(p)).toBe(true)
  } finally {
    await session.dispose(app)
    cleanupTestRepository(repoPath)
  }
})
