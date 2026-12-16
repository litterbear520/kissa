// UI check driver 20: shoots the reset tab order with plugin tabs states into SHOT_DIR (run by ../shoot.sh).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test, expect } from '@stablyai/playwright-test'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import {
  waitForActiveWorktree,
  waitForSessionReady
} from '../../../tests/e2e/desktop/renderer-probes/store'
import {
  attachRepoAndOpenTerminal,
  createRestartSession
} from '../../../tests/e2e/desktop/electron-fixtures/orca-restart'
import { createSeededTestRepo } from '../../../tests/e2e/workspaces/repository-fixtures/seeded-test-repo'
import { cleanupTestRepository } from '../../../tests/e2e/global-teardown'
import { installClaudeStubForGolden } from '../../../tests/e2e/golden-journeys/multi-window/multi-window-bot-golden-setup'
import { claimNewWindow } from '../../../tests/e2e/golden-journeys/multi-window/multi-window-golden-steps'
import { findPageByWindowKey } from '../../../tests/e2e/golden-journeys/multi-window/multi-window-golden-assertions'
import { capture } from './capture'
import { steadyApp } from './fixture'
import type { ActiveRightSidebarTab } from '../../../src/shared/ui-chrome/ui-chrome-types'

const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'ui-shots-20')
const PREFIX = process.env.SHOT_PREFIX ?? 'passero'
const PLUGINS = ['hello-orca', 'hello-components'].map((id) =>
  path.join(process.cwd(), 'examples', 'plugins', id)
)
const HELLO = 'plugin:local.hello-orca/hello'
const TODOS = 'plugin:local.hello-components/todos'
const stub = installClaudeStubForGolden(fs.mkdtempSync(path.join(os.tmpdir(), 'ui20-bin-')))

function note(line: string): void {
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

async function shot(page: Page, name: string, moveMouse = true): Promise<void> {
  if (moveMouse) {
    await page.mouse.move(700, 450)
  }
  await page.waitForTimeout(800)
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  await capture(page, { path: path.join(SHOT_DIR, `${PREFIX}-${name}.png`), scale: 'css' })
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
  await page.waitForTimeout(800)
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
const RESET = /^(重置标签页顺序|Reset tab order)$/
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
    return `order=${JSON.stringify(s.activityBarOrder)} botOrder=${JSON.stringify(s.activityBarBotOrder)} hidden=${JSON.stringify(s.activityBarHidden)} seen=${seen}`
  })
const hiddenList = (page: Page): Promise<string[]> =>
  page.evaluate(() => [...window.__store!.getState().activityBarHidden].sort())

async function openMore(page: Page): Promise<void> {
  await page.getByRole('button', { name: MORE }).last().click({ force: true })
  await expect(page.getByRole('menu')).toBeVisible()
  await page.waitForTimeout(400)
}

// Plugin rows in the ⋯ menu: name plus whether it shows the "remove from tab bar" button (pinned).
const morePlugins = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const menu = document.querySelector('[role="menu"]')
    if (!menu) {
      return 'closed'
    }
    return [...menu.querySelectorAll('[data-activity-item-id^="plugin:"]')]
      .map((el) => {
        const id = el.getAttribute('data-activity-item-id') ?? ''
        const pinned = Boolean(
          el.parentElement?.querySelector(
            '[aria-label^="Remove from tab bar"], [aria-label^="从标签栏移除"]'
          )
        )
        return `${id}${pinned ? '(pinned)' : ''}`
      })
      .join(',')
  })

async function resetFromStrip(page: Page): Promise<void> {
  await page
    .locator('[data-right-sidebar-panel-column] button[data-activity-item-id="explorer"]')
    .first()
    .click({ button: 'right', force: true })
  await page.waitForTimeout(500)
  await page.getByRole('menuitem', { name: RESET }).click({ force: true })
  await page.waitForTimeout(1200)
}

const botState = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const s = window.__store!.getState()
    const botTabs = [...document.querySelectorAll('[data-passero-bot-tab]')]
      .filter((el) => el.getBoundingClientRect().width > 0)
      .map((el) => el.getAttribute('data-passero-bot-tab'))
    return `botTabs=${botTabs.join(',')} botOrder=${JSON.stringify(s.activityBarBotOrder)} order=${JSON.stringify(s.activityBarOrder)} hidden=${JSON.stringify(s.activityBarHidden)}`
  })

test('ui 20 reset puts plugin tabs back under the more menu, also after a restart', async (// oxlint-disable-next-line no-empty-pattern -- owns its launches
{}, testInfo) => {
  test.setTimeout(420_000)
  const repoPath = createSeededTestRepo({ publishPath: false })
  const session = createRestartSession(testInfo, {
    PATH: [stub.binDir, process.env.PATH ?? ''].join(path.delimiter)
  })
  let app: Awaited<ReturnType<typeof session.launch>>['app'] | undefined
  try {
    const first = await session.launch()
    await steadyApp(first.app)
    app = first.app
    const p = first.page
    await sizeWindow(app)
    await waitForSessionReady(p)
    await attachRepoAndOpenTerminal(p, repoPath)
    await waitForActiveWorktree(p)
    await p.evaluate(async (wrapperPath) => {
      await window.__store!.getState().updateSettings({
        uiLanguage: 'zh',
        theme: 'dark',
        defaultTuiAgent: 'claude',
        claudeCodeThemeSyncOffer: 'settled',
        agentCmdOverrides: { claude: wrapperPath }
      })
    }, stub.wrapperPath)
    await p.waitForTimeout(1500)

    note(`installed: ${(await installPlugins(p)).join(', ')}`)
    await p.waitForTimeout(2500)
    await setRsb(p, true, 'explorer')
    note(`after install: strip=${(await stripIds(p)).join(',')} ${await pinState(p)}`)
    expect(await hiddenList(p)).toEqual([TODOS, HELLO].sort())

    // Pin Hello Orca from the ⋯ menu, then move it left with the tab's own menu.
    await openMore(p)
    await p
      .getByRole('menuitem', { name: /Hello Orca/ })
      .first()
      .click({ force: true })
    await p.waitForTimeout(1500)
    await setRsb(p, true, 'explorer')
    await p
      .locator(`[data-right-sidebar-panel-column] button[data-activity-item-id="${HELLO}"]`)
      .first()
      .click({ button: 'right', force: true })
    await p.waitForTimeout(500)
    await p.getByRole('menuitem', { name: /^(左移|Move left)$/ }).click({ force: true })
    await p.waitForTimeout(800)
    const before = await stripIds(p)
    note(`before reset: strip=${before.join(',')} ${await pinState(p)}`)
    expect(before).toContain(HELLO)
    await shot(p, 'before-reset')
    await p
      .locator('[data-right-sidebar-panel-column] button[data-activity-item-id="explorer"]')
      .first()
      .click({ button: 'right', force: true })
    await p.waitForTimeout(600)
    await shot(p, 'before-reset-menu')
    await p.keyboard.press('Escape')
    await p.waitForTimeout(300)

    await resetFromStrip(p)
    const after = await stripIds(p)
    note(`after reset: strip=${after.join(',')} ${await pinState(p)}`)
    expect(after.filter((id) => id.startsWith('plugin:'))).toEqual([])
    expect(await hiddenList(p)).toEqual([TODOS, HELLO].sort())
    await shot(p, 'after-reset')
    await openMore(p)
    const more = await morePlugins(p)
    note(`after reset ⋯ menu plugins: ${more}`)
    expect(more).not.toContain('(pinned)')
    expect(more).toContain(HELLO)
    expect(more).toContain(TODOS)
    await shot(p, 'after-reset-more', false)
    await p.keyboard.press('Escape')

    // Pin again after the reset: a pin still sticks (the reset watcher must not undo it).
    await openMore(p)
    await p
      .getByRole('menuitem', { name: /Hello Orca/ })
      .first()
      .click({ force: true })
    await p.waitForTimeout(1500)
    await setRsb(p, true, 'explorer')
    note(`pin after reset: strip=${(await stripIds(p)).join(',')} ${await pinState(p)}`)
    expect(await stripIds(p)).toContain(HELLO)
    // Pin the other one too, so the hidden list goes empty through a pin, not a reset.
    await openMore(p)
    await p
      .getByRole('menuitem', { name: /^Hello Components/ })
      .first()
      .click({ force: true })
    await p.waitForTimeout(1500)
    await setRsb(p, true, 'explorer')
    note(`both pinned: strip=${(await stripIds(p)).join(',')} ${await pinState(p)}`)
    expect(await hiddenList(p)).toEqual([])

    // Bot page reset only puts the bot tabs back; pins and the workspace order stay.
    const bot = await p.evaluate(async () => {
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: bots.create answers with its new bot as the result; a failed call reads as null below
      const response = (await window.api.runtime.call({
        method: 'bots.create',
        params: { name: 'Atlas', agent: 'claude', avatar: 'mascot:A1' }
      })) as { result?: { bot?: { folderWorkspaceId: string } } }
      return response?.result?.bot?.folderWorkspaceId ?? null
    })
    expect(bot).toBeTruthy()
    await p.evaluate((key) => {
      const s = window.__store!.getState()
      s.setActiveView('terminal')
      s.setActiveWorktree(key)
      s.setActivityBarBotOrder(['bot-chats', 'explorer', 'bot-activity', 'bot-connectors'])
      s.setActivityBarOrder(['explorer', 'source-control'])
    }, `folder:${bot}`)
    await p.waitForTimeout(3000)
    note(`bot page before its reset: ${await botState(p)}`)
    await p.locator('[data-passero-bot-tab]').first().click({ button: 'right' })
    await p.waitForTimeout(600)
    await p.getByRole('menuitem', { name: RESET }).click()
    await p.waitForTimeout(1200)
    const afterBotReset = await botState(p)
    note(`bot page after its reset: ${afterBotReset}`)
    expect(await p.evaluate(() => window.__store!.getState().activityBarBotOrder)).toEqual([])
    expect(await p.evaluate(() => window.__store!.getState().activityBarOrder)).toEqual([
      'explorer',
      'source-control'
    ])
    expect(await hiddenList(p)).toEqual([])

    // Back on the workspace: reset from the ⋯ menu row's context menu this time, then restart.
    await p.evaluate(() => {
      const s = window.__store!.getState()
      const wt = Object.values(s.worktreesByRepo).flat()[0]
      s.setActiveWorktree(wt.id)
    })
    await p.waitForTimeout(2500)
    await setRsb(p, true, 'explorer')
    await openMore(p)
    await p
      .locator(
        '[role="menu"] [data-activity-item-id="explorer"], [role="menu"] [data-activity-item-id="source-control"]'
      )
      .first()
      .click({ button: 'right', force: true })
      .catch(async () => {
        await p.keyboard.press('Escape')
        await p
          .locator('[data-right-sidebar-panel-column] button[data-activity-item-id="explorer"]')
          .first()
          .click({ button: 'right', force: true })
      })
    await p.waitForTimeout(500)
    await p.getByRole('menuitem', { name: RESET }).last().click({ force: true })
    await p.waitForTimeout(1500)
    await p.keyboard.press('Escape')
    note(`second reset: strip=${(await stripIds(p)).join(',')} ${await pinState(p)}`)
    expect(await hiddenList(p)).toEqual([TODOS, HELLO].sort())
    // A workspace popped out into its own window: pin there, reset there, both windows end collapsed.
    const secondary = await p.evaluate(() => {
      const s = window.__store!.getState()
      return (
        Object.values(s.worktreesByRepo)
          .flat()
          .find((wt) => !wt.isMainWorktree)?.id ?? null
      )
    })
    expect(secondary).toBeTruthy()
    const key = await claimNewWindow(p, {
      kind: 'workspace',
      hostId: 'local',
      workspaceKey: secondary!
    })
    const ws = await findPageByWindowKey(app!, key)
    await ws.waitForLoadState('domcontentloaded')
    await waitForSessionReady(ws)
    await sizeWindow(app!)
    await ws.waitForTimeout(2500)
    await setRsb(ws, true, 'explorer')
    await openMore(ws)
    await ws
      .getByRole('menuitem', { name: /Hello Orca/ })
      .first()
      .click({ force: true })
    await ws.waitForTimeout(1500)
    await setRsb(ws, true, 'explorer')
    note(`workspace window pinned: strip=${(await stripIds(ws)).join(',')} ${await pinState(ws)}`)
    expect(await stripIds(ws)).toContain(HELLO)
    await resetFromStrip(ws)
    await ws.waitForTimeout(1000)
    note(
      `workspace window after reset: strip=${(await stripIds(ws)).join(',')} ${await pinState(ws)}`
    )
    note(`main window after the workspace window's reset: ${await pinState(p)}`)
    expect((await stripIds(ws)).filter((id) => id.startsWith('plugin:'))).toEqual([])
    expect(await hiddenList(ws)).toEqual([TODOS, HELLO].sort())
    expect(await hiddenList(p)).toEqual([TODOS, HELLO].sort())
    await shot(ws, 'workspace-window-after-reset')
    await p.waitForTimeout(1500)
    await session.close(app)
    app = undefined

    const second = await session.launch()
    await steadyApp(second.app)
    app = second.app
    const q = second.page
    await sizeWindow(app)
    await waitForSessionReady(q)
    await waitForActiveWorktree(q).catch(() => {})
    await q.waitForTimeout(3000)
    await setRsb(q, true, 'explorer')
    const restarted = await stripIds(q)
    note(`after restart: strip=${restarted.join(',')} ${await pinState(q)}`)
    expect(restarted.filter((id) => id.startsWith('plugin:'))).toEqual([])
    expect(await hiddenList(q)).toEqual([TODOS, HELLO].sort())
    await shot(q, 'after-restart')
    await openMore(q)
    note(`after restart ⋯ menu plugins: ${await morePlugins(q)}`)
    await shot(q, 'after-restart-more', false)
  } finally {
    await session.dispose(app)
    cleanupTestRepository(repoPath)
  }
})
