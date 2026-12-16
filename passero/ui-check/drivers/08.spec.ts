// UI check driver 08: shoots the details panel states into SHOT_DIR (run by ../shoot.sh).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { test } from '../../../tests/e2e/desktop/electron-fixtures/orca-app'
import {
  ensureTerminalVisible,
  waitForActiveWorktree,
  waitForSessionReady
} from '../../../tests/e2e/desktop/renderer-probes/store'
import { claimNewWindow } from '../../../tests/e2e/golden-journeys/multi-window/multi-window-golden-steps'
import { capture } from './capture'
import type { ActiveRightSidebarTab } from '../../../src/shared/ui-chrome/ui-chrome-types'
import { findPageByWindowKey } from '../../../tests/e2e/golden-journeys/multi-window/multi-window-golden-assertions'

const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'ui-shots-08')
const PREFIX = process.env.SHOT_PREFIX ?? 'passero'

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

const DETAILS = /^(Details|详情)$/
const TOGGLE = /^(Toggle right sidebar|切换右侧边栏)$/

const detailsState = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const s = window.__store!.getState()
    const shown = Boolean(document.querySelector('[data-passero-details]'))
    const open = [...document.querySelectorAll('[data-details-section]')]
      .filter((el) => el.querySelector(':scope > button[aria-expanded="true"]'))
      .map((el) => el.getAttribute('data-details-section'))
    const all = [...document.querySelectorAll('[data-details-section]')].map((el) =>
      el.getAttribute('data-details-section')
    )
    const strip = [
      ...document.querySelectorAll('[data-right-sidebar-panel-column] [data-activity-item-id]')
    ]
      .filter((el) => el.tagName === 'BUTTON' && !el.closest('[role="menu"]'))
      .map((el) => el.getAttribute('data-activity-item-id'))
    return `rsbOpen=${s.rightSidebarOpen} tab=${s.rightSidebarTab} details=${shown} sections=${all.join(',')} expanded=${open.join(',')} strip=${strip.join(',')}`
  })

async function clickDetails(page: Page): Promise<void> {
  await page.getByRole('button', { name: DETAILS }).first().click({ force: true })
  await page.waitForTimeout(1200)
}

async function expandOnly(page: Page, sections: string[]): Promise<void> {
  const all = await page.evaluate(() =>
    [...document.querySelectorAll('[data-details-section]')].map((el) =>
      el.getAttribute('data-details-section')!
    )
  )
  for (const s of all) {
    const btn = page.locator(`[data-details-section="${s}"] > button[aria-expanded]`)
    const isOpen = (await btn.getAttribute('aria-expanded')) === 'true'
    if (isOpen !== sections.includes(s)) {
      await btn.click({ force: true })
      await page.waitForTimeout(500)
    }
  }
  await page.waitForTimeout(1200)
}

test('ui shots 08', async ({ orcaPage: page, electronApp, testRepoPath }) => {
  test.setTimeout(400_000)
  await sizeWindow(electronApp)
  await waitForActiveWorktree(page)
  await ensureTerminalVisible(page)
  await setTheme(page, 'dark')

  // Changes for the Changes section.
  fs.appendFileSync(path.join(testRepoPath, 'README.md'), '\nA changed line.\nAnother line.\n')
  await page.waitForTimeout(1500)
  await shot(page, 'closed')
  note(`closed: ${await detailsState(page)}`)

  await page.getByRole('button', { name: TOGGLE }).first().click({ force: true })
  await page.waitForTimeout(1200)
  await setRsb(page, true, 'source-control')
  await shot(page, 'sidebar-open')
  note(`sidebar open: ${await detailsState(page)}`)

  await clickDetails(page)
  await shot(page, 'details')
  note(`details button from the open sidebar: ${await detailsState(page)}`)

  await expandOnly(page, ['checks'])
  await shot(page, 'checks-nopr')
  await expandOnly(page, ['ports'])
  await shot(page, 'ports')
  note(`ports expanded: ${await detailsState(page)}`)

  // The workspace's notes and linked issue, from the hover card's data.
  const wtId = await page.evaluate(() => window.__store!.getState().activeWorktreeId!)
  await page.evaluate(async (id) => {
    await window.__store!.getState().updateWorktreeMeta(id, {
      comment:
        'Prototype first, build after review.\nOnly Changes and Files stay in the right sidebar.',
      linkedIssue: 12
    })
  }, wtId)
  await expandOnly(page, [])
  const noteRow = page
    .locator('[data-passero-details] [aria-expanded]')
    .filter({ hasText: 'Prototype first' })
  if (await noteRow.count()) {
    await noteRow.first().click({ force: true })
    await page.waitForTimeout(500)
  }
  await shot(page, 'env-note')
  note(
    `env rows: ${await page
      .locator('[data-passero-details]')
      .innerText()
      .then((s) => s.split('\n').slice(0, 8).join(' | '))}`
  )

  const pathRow = page.locator('[data-passero-details] [title]').filter({ hasText: '·' }).first()
  await pathRow.hover({ force: true })
  await page
    .getByRole('button', { name: /^(Open in|打开方式|在…中打开|打开于)$/ })
    .first()
    .click({ force: true })
  await page.waitForTimeout(800)
  await capture(page, { path: path.join(SHOT_DIR, `${PREFIX}-open-in-menu.png`), scale: 'css' })
  note(`open-in menu items: ${(await page.getByRole('menuitem').allInnerTexts()).join(' / ')}`)
  await escape(page)

  // The two buttons switch: toggle leaves Details for the tabs; Details again closes the slot.
  await page.getByRole('button', { name: TOGGLE }).first().click({ force: true })
  await page.waitForTimeout(800)
  note(`toggle while details shows: ${await detailsState(page)}`)
  await clickDetails(page)
  note(`details from the tabs: ${await detailsState(page)}`)
  await clickDetails(page)
  note(`details while details shows: ${await detailsState(page)}`)

  // Routes into the moved tabs, through the real shortcuts.
  const mod = process.platform === 'darwin' ? 'Meta' : 'Control'
  await page.evaluate(() =>
    window.__store!.getState().setKeybindingOverride('sidebar.checks.toggle', ['Mod+Alt+Shift+K'])
  )
  await clickDetails(page)
  await expandOnly(page, [])
  await setRsb(page, false)
  await page.evaluate(() => {
    const active = document.activeElement
    if (active instanceof HTMLElement) {
      active.blur()
    }
  })
  await page.keyboard.press(`${mod}+Alt+Shift+K`)
  await page.waitForTimeout(1500)
  note(
    `checks shortcut (bound to Mod+Alt+Shift+K) with the sidebar closed: ${await detailsState(page)}`
  )
  await expandOnly(page, [])
  await setRsb(page, false)
  await page.evaluate(() => {
    const active = document.activeElement
    if (active instanceof HTMLElement) {
      active.blur()
    }
  })
  await page.keyboard.press(`${mod}+Shift+I`)
  await page.waitForTimeout(1500)
  note(`ports shortcut with the sidebar closed: ${await detailsState(page)}`)
  await page.evaluate(() => {
    const active = document.activeElement
    if (active instanceof HTMLElement) {
      active.blur()
    }
  })
  await page.keyboard.press(`${mod}+Shift+I`)
  await page.waitForTimeout(1200)
  note(`ports shortcut again while details shows: ${await detailsState(page)}`)

  // Mod+F with focus inside Details must not open the hidden explorer's search.
  await setRsb(page, true, 'explorer')
  await clickDetails(page)
  await page.locator('[data-details-section="changes"] > button').focus()
  await page.keyboard.press(`${mod}+F`)
  await page.waitForTimeout(800)
  note(
    `Mod+F inside details: ${await detailsState(page)} focus=${await page.evaluate(() => {
      const a = document.activeElement
      return a?.closest('[data-passero-details]')
        ? 'in details'
        : a?.hasAttribute('data-file-search-input')
          ? 'file search input'
          : `${a?.tagName ?? 'none'} ${a?.getAttribute('aria-label') ?? ''}`
    })}`
  )
  await escape(page)
  await setRsb(page, true, 'source-control')
  await clickDetails(page)

  // Light theme.
  await escape(page)
  await setTheme(page, 'light')
  await page.waitForTimeout(2000)
  await expandOnly(page, ['changes'])
  await shot(page, 'light-details')
  await setTheme(page, 'dark')

  // Side activity bar layout.
  await page.evaluate(() => window.__store!.getState().setActivityBarPosition('side'))
  await page.waitForTimeout(800)
  await shot(page, 'side-layout-details')
  note(`side layout: ${await detailsState(page)}`)
  await page.evaluate(() => window.__store!.getState().setActivityBarPosition('top'))
  await page.waitForTimeout(800)

  // A workspace popped out into its own window.
  await page.evaluate((id) => window.__store!.getState().setActiveWorktree(id), wtId)
  await page.waitForTimeout(800)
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
  await shot(ws, 'workspace-window-closed')
  await ws.getByRole('button', { name: DETAILS }).first().click({ force: true })
  await ws.waitForTimeout(1500)
  await shot(ws, 'workspace-window-details')
  note(`workspace window: ${await detailsState(ws)}`)
})

test('ui shots 08 folder', async ({ orcaPage: page, electronApp }) => {
  test.setTimeout(200_000)
  await sizeWindow(electronApp)
  await waitForActiveWorktree(page)
  await ensureTerminalVisible(page)
  await setTheme(page, 'dark')
  // A folder workspace (a project group's workspace, key folder:<id>).
  await setRsb(page, false)
  const folderPath = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'passero-08-folder-')))
  const folderKey = await page.evaluate(async (folderPath) => {
    const s = window.__store!.getState()
    const repo = s.repos[0]
    const group = await s.createProjectGroup('robot-lab', 'local')
    if (!group) {
      return 'error: no group'
    }
    await s.moveProjectToGroup(repo, group.id)
    const r = await window.__store!.getState().createFolderWorkspace(
      {
        projectGroupId: group.id,
        name: 'dev',
        folderPath,
        connectionId: null,
        linkedTask: null
      },
      { runtimeEnvironmentId: null }
    )
    if (!r) {
      return 'error: no folder workspace'
    }
    const key = `folder:${r.folderWorkspace.id}`
    window.__store!.getState().setActiveWorktree(key)
    return key
  }, folderPath)
  note(`folder workspace: ${folderKey}`)
  await page.waitForTimeout(2500)
  await clickDetails(page)
  await expandOnly(page, ['workspaces', 'pr-checks'])
  await shot(page, 'folder')
  note(`folder: ${await detailsState(page)}`)
  await setRsb(page, false)
  fs.rmSync(folderPath, { recursive: true, force: true })
})
