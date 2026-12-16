// UI check driver 13: shoots the greeting and project row in the project window states into SHOT_DIR (run by ../shoot.sh).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, type ElectronApplication, type Page } from '@stablyai/playwright-test'
import { steadyApp, test } from './fixture'
import { createRestartSession } from '../../../tests/e2e/desktop/electron-fixtures/orca-restart'
import { waitForSessionReady } from '../../../tests/e2e/desktop/renderer-probes/store'
import { createSeededTestRepo } from '../../../tests/e2e/workspaces/repository-fixtures/seeded-test-repo'
import { cleanupTestRepository } from '../../../tests/e2e/global-teardown'
import { dismissSetupScriptPrompts } from '../../../tests/e2e/workspaces/sidebar/sidebar-setup-prompt'
import { findPageByWindowKey } from '../../../tests/e2e/golden-journeys/multi-window/multi-window-golden-assertions'
import {
  attachGitRepo,
  claimNewWindow
} from '../../../tests/e2e/golden-journeys/multi-window/multi-window-golden-steps'
import { capture } from './capture'
import { workspaceIdentityOf } from '../../../src/shared/window-ownership/window-claims'

const SHOT_DIR = process.env.SHOT_DIR
// A claude on PATH that records how it was started, so the agent path can be checked without a real CLI.
const stubDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui13-bin-'))
const agentLog = path.join(stubDir, 'claude-args.log')
fs.writeFileSync(
  path.join(stubDir, 'claude'),
  `#!/bin/sh\necho "$PWD :: $*" >> '${agentLog}'\nsleep 600\n`,
  { mode: 0o755 }
)
const say = (line: string): void => console.log(`UI13 ${line}`)

async function sizeWindows(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    for (const w of BrowserWindow.getAllWindows()) {
      w.setContentSize(1440, 900)
    }
  })
}

async function shot(page: Page, name: string): Promise<void> {
  if (!SHOT_DIR) {
    return
  }
  await page.waitForTimeout(800)
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  await capture(page, { path: path.join(SHOT_DIR, `passero-${name}.png`) })
}

const greeting = (page: Page) => page.locator('.max-w-\\[720px\\]').last()

async function openGreeting(page: Page): Promise<void> {
  const nav = page.getByRole('button', { name: /^(New session|新会话)/ }).first()
  if (await nav.isVisible().catch(() => false)) {
    await nav.click()
  } else {
    say('no New session row in this sidebar; pressing Cmd+N')
    await page.locator('body').press('ControlOrMeta+n')
  }
  await expect(greeting(page).getByRole('textbox')).toBeVisible({ timeout: 15_000 })
}

async function pickFromChip(page: Page, chipText: string | RegExp, item: string | RegExp) {
  await greeting(page).getByRole('button').filter({ hasText: chipText }).first().click()
  await page.getByRole('menuitem', { name: item }).first().click()
}

async function sendTerminalCommand(page: Page, command: string): Promise<void> {
  await pickFromChip(page, /^(Chat|聊天)$/, /^(Terminal|终端)$/)
  const box = greeting(page).getByRole('textbox')
  await box.click()
  await page.keyboard.type(command)
  await page.keyboard.press('Enter')
}

const storeOf = (page: Page) =>
  page.evaluate(() => {
    const s = window.__store!.getState()
    return {
      active: s.activeWorktreeId,
      tabs: Object.fromEntries(
        Object.entries(s.unifiedTabsByWorktree).map(([id, tabs]) => [id, tabs.length])
      ),
      worktrees: Object.fromEntries(
        Object.entries(s.worktreesByRepo).map(([id, rows]) => [id, rows.map((row) => row.id)])
      )
    }
  })

test('ui13 verify and shots', async (// oxlint-disable-next-line no-empty-pattern -- manages its own restart session
{}, testInfo) => {
  test.setTimeout(420_000)
  const repoAPath = createSeededTestRepo({ publishPath: false })
  const repoBPath = createSeededTestRepo({ publishPath: false })
  const session = createRestartSession(testInfo, {
    PATH: [stubDir, process.env.PATH ?? ''].join(path.delimiter)
  })
  const { app, page: main } = await session.launch()
  await steadyApp(app)
  try {
    await waitForSessionReady(main)
    await dismissSetupScriptPrompts(main)
    await main.evaluate(async () => {
      await window.__store!.getState().updateSettings({ uiLanguage: 'en', theme: 'dark' })
    })
    const repoA = await attachGitRepo(main, repoAPath, 2)
    const repoB = await attachGitRepo(main, repoBPath, 2)
    const nameOf = (id: string) =>
      main.evaluate(
        (repoId) => window.__store!.getState().repos.find((r) => r.id === repoId)!.displayName,
        id
      )
    const nameA = await nameOf(repoA.repoId)
    const nameB = await nameOf(repoB.repoId)
    const wtB1 = repoB.primaryWorktreeId

    const projectKey = await claimNewWindow(main, {
      kind: 'project',
      hostId: 'local',
      repoId: repoA.repoId
    })
    const projectPage = await findPageByWindowKey(app, projectKey)
    await waitForSessionReady(projectPage)
    const workspaceKey = await claimNewWindow(main, {
      kind: 'workspace',
      hostId: 'local',
      workspaceKey: wtB1
    })
    const workspacePage = await findPageByWindowKey(app, workspaceKey)
    await waitForSessionReady(workspacePage)
    await sizeWindows(app)
    for (const page of [main, projectPage, workspacePage]) {
      page.setDefaultTimeout(20_000)
    }
    say(
      `main url=${main.url()} title=${await main.title()} sidebar=${JSON.stringify((await main.getByRole('button').allInnerTexts()).slice(0, 12))}`
    )
    say(`windows project=${projectKey} workspace=${workspaceKey}`)

    // Issue 2: a message from main's new chat page to a workspace that sits in its own window.
    // Fixed names: the typed commands show in the shots.
    const mark2 = path.join(os.tmpdir(), 'ui13-mark2')
    fs.rmSync(mark2, { force: true })
    await openGreeting(main)
    say(
      `greeting open, chips: ${(await greeting(main).locator('button').allInnerTexts()).join(' | ')}`
    )
    await pickFromChip(main, new RegExp(`^(${nameA}|${nameB})$`), nameB)
    const locationLabel = (await greeting(main).locator('button').allInnerTexts()).join(' | ')
    say(`issue2 chips: ${locationLabel}`)
    const tabsBefore2 = (await storeOf(workspacePage)).tabs[wtB1] ?? 0
    await sendTerminalCommand(main, `printf ok > '${mark2}'`)
    const ran2 = await expect
      .poll(() => fs.existsSync(mark2), { timeout: 30_000 })
      .toBe(true)
      .then(
        () => true,
        () => false
      )
    const ws2 = await storeOf(workspacePage)
    const main2 = await storeOf(main)
    say(
      `issue2 command ran=${ran2} workspaceWindow tabs ${tabsBefore2}->${ws2.tabs[wtB1] ?? 0} mainWindow tabs=${main2.tabs[wtB1] ?? 0} mainDraft="${await greeting(
        main
      )
        .locator('textarea')
        .inputValue()
        .catch(() => '(no textarea)')}"`
    )

    // Issue 2, agent path: the same workspace, a CLI agent with a first message.
    await openGreeting(main)
    await pickFromChip(main, new RegExp(`^(${nameA}|${nameB})$`), nameB)
    await greeting(main)
      .getByRole('button')
      .filter({ hasText: /^(Chat|聊天)$/ })
      .first()
      .click()
    const modes = (await main.getByRole('menuitem').allInnerTexts()).map((t) => t.trim())
    say(`mode menu: ${JSON.stringify(modes)}`)
    const claudeMode = main.getByRole('menuitem', { name: /Claude/ }).first()
    if (await claudeMode.isVisible().catch(() => false)) {
      await claudeMode.click()
      const prompt = 'ui13 agent prompt'
      await greeting(main).locator('[contenteditable="true"]').first().click()
      await main.keyboard.type(prompt)
      await main.keyboard.press('Enter')
      const started = await expect
        .poll(() => (fs.existsSync(agentLog) ? fs.readFileSync(agentLog, 'utf8') : ''), {
          timeout: 30_000
        })
        .toContain(prompt)
        .then(
          () => true,
          () => false
        )
      const ws2b = await storeOf(workspacePage)
      say(
        `issue2 agent started=${started} log=${JSON.stringify(fs.existsSync(agentLog) ? fs.readFileSync(agentLog, 'utf8').trim() : '')} workspaceWindow tabs=${ws2b.tabs[wtB1] ?? 0} mainWindow tabs=${(await storeOf(main)).tabs[wtB1] ?? 0}`
      )
    } else {
      await main.keyboard.press('Escape')
      say('issue2 agent: no Claude CLI mode listed')
    }

    // Issue 1: a new workspace for a project that sits in its own window, from main's new chat page.
    const mark1 = path.join(os.tmpdir(), 'ui13-mark1')
    fs.rmSync(mark1, { force: true })
    const before1 = (await storeOf(projectPage)).worktrees[repoA.repoId] ?? []
    await openGreeting(main)
    await pickFromChip(main, new RegExp(`^(${nameA}|${nameB})$`), nameA)
    await pickFromChip(main, /^main$/, /^(New workspace|新工作区)$/)
    say(`issue1 chips: ${(await greeting(main).locator('button').allInnerTexts()).join(' | ')}`)
    await sendTerminalCommand(main, `printf ok > '${mark1}'`)
    const ran1 = await expect
      .poll(() => fs.existsSync(mark1), { timeout: 90_000 })
      .toBe(true)
      .then(
        () => true,
        () => false
      )
    const after1 = await storeOf(projectPage)
    const created = (after1.worktrees[repoA.repoId] ?? []).filter((id) => !before1.includes(id))
    const owner = await main.evaluate(() => window.api.ownership!.get())
    say(
      `issue1 command ran=${ran1} created=${JSON.stringify(created)} projectWindow tabs=${JSON.stringify(created.map((id) => after1.tabs[id] ?? 0))} owners=${JSON.stringify(created.map((id) => owner.ownerByWorkspace[workspaceIdentityOf('local', id)] ?? 'main'))}`
    )

    // Issues 5 and 6: right-click and the keyboard context menu on main's project row.
    await main.keyboard.press('Escape')
    const header = main.locator(`[data-repo-header-id="${repoB.repoId}"]`).first()
    const menuItems = async () =>
      (await main.getByRole('menuitem').allInnerTexts())
        .map((t) => t.trim().split('\n')[0])
        .filter(Boolean)
    await header.click({ button: 'right' })
    await main
      .getByRole('menu')
      .first()
      .waitFor({ timeout: 5_000 })
      .catch(() => undefined)
    say(`issue6 right-click items: ${JSON.stringify(await menuItems())}`)
    await main.keyboard.press('Escape')
    await header.focus()
    await main.keyboard.press('Shift+F10')
    const viaKey = await main
      .getByRole('menu')
      .first()
      .isVisible({ timeout: 2_000 })
      .catch(() => false)
    say(
      `issue5 Shift+F10 opened menu=${viaKey} items=${JSON.stringify(viaKey ? await menuItems() : [])}`
    )
    await main.keyboard.press('Escape')
    // Chromium sends a menu-key contextmenu at (0,0); on macOS Shift+F10 sends none, so send that event directly.
    await header.evaluate((el) => {
      const row = el.closest('.relative') ?? el
      row.dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 0, clientY: 0 })
      )
    })
    const viaEvent = await main
      .getByRole('menu')
      .first()
      .isVisible({ timeout: 3_000 })
      .catch(() => false)
    say(
      `issue5 keyboard contextmenu (0,0) opened menu=${viaEvent} items=${JSON.stringify(viaEvent ? await menuItems() : [])}`
    )
    await main.keyboard.press('Escape')

    const projectRow = projectPage.locator(`[data-repo-header-id="${repoA.repoId}"]`).first()
    await projectRow.hover()
    const rowButtons = await projectRow
      .getByRole('button')
      .evaluateAll((nodes) => nodes.map((n) => n.getAttribute('aria-label')).filter(Boolean))
    say(`project window row buttons: ${JSON.stringify(rowButtons)}`)

    if (SHOT_DIR) {
      await main.evaluate(async () => {
        await window.__store!.getState().updateSettings({ uiLanguage: 'zh' })
      })
      await main.waitForTimeout(1000)
      await header.click({ button: 'right', position: { x: 60, y: 12 } })
      await shot(main, 'right-click-menu')
      await main.keyboard.press('Escape')
      await header.evaluate((el) => {
        const row = el.closest('.relative') ?? el
        row.dispatchEvent(
          new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 0, clientY: 0 })
        )
      })
      await shot(main, 'keyboard-menu')
      await main.keyboard.press('Escape')
      await projectPage.waitForTimeout(800)
      await projectRow.hover()
      await shot(projectPage, 'project-window-row')
      await workspacePage.mouse.move(1300, 860)
      await shot(workspacePage, 'workspace-window-after-send')
    }
  } finally {
    await session.dispose(app)
    cleanupTestRepository(repoAPath)
    cleanupTestRepository(repoBPath)
  }
})
