// UI check driver 04: shoots the greeting page and new chat states into SHOT_DIR (run by ../shoot.sh).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from './fixture'
import {
  ensureTerminalVisible,
  waitForActiveWorktree
} from '../../../tests/e2e/desktop/renderer-probes/store'
import { openSidebarWorkspaceComposer } from '../../../tests/e2e/workspaces/sidebar/sidebar-project-dialog'
import { capture } from './capture'
import { dismissSetupScriptPrompts } from '../../../tests/e2e/workspaces/sidebar/sidebar-setup-prompt'

const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'shots04')
const STUB = path.join(process.cwd(), 'tests', 'e2e', 'fixtures', 'structured-pi-stub.cjs')
const notes: string[] = []

function createPiStubBin(): { binDir: string; wrapperPath: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-shots-pi-'))
  const binDir = path.join(dir, 'bin')
  fs.mkdirSync(path.join(dir, 'sessions'), { recursive: true })
  fs.mkdirSync(binDir, { recursive: true })
  const wrapperPath = path.join(binDir, 'pi')
  const cmd = `"${process.execPath}" "${STUB}" "${path.join(dir, 'pi.jsonl')}" "${path.join(dir, 'sessions')}"`
  fs.writeFileSync(wrapperPath, `#!/bin/sh\nexec ${cmd} "$@"\n`)
  fs.chmodSync(wrapperPath, 0o755)
  return { binDir, wrapperPath }
}

const stub = createPiStubBin()
test.use({
  launchEnv: { PATH: [stub.binDir, process.env.PATH ?? ''].join(path.delimiter) },
  orcaAppExtraArgs: ['--force-color-profile=srgb', '--force-device-scale-factor=1'],
  screenshot: 'off',
  trace: 'off'
})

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

// Recent's rows sort by last activity, and the sessions started here act within the same moments.
const RECENT_ROWS =
  '[data-passero-recent] > :not([data-passero-recent-heading]):not([data-passero-recent-row="view-all"])'

async function shot(page: Page, name: string, maskRecent = false): Promise<void> {
  await page.mouse.move(1300, 860)
  await page.waitForTimeout(700)
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  await capture(page, {
    path: path.join(SHOT_DIR, `passero-${name}.png`),
    ...(maskRecent ? { mask: [page.locator(RECENT_ROWS)] } : {})
  })
}

async function escape(page: Page): Promise<void> {
  await page.keyboard.press('Escape')
  await page.waitForTimeout(250)
}

function newChatPage(page: Page) {
  return page.locator('.max-w-\\[720px\\]').last()
}

async function tabCount(page: Page, worktreeId: string): Promise<number> {
  return page.evaluate(
    (id) => (window.__store!.getState().unifiedTabsByWorktree[id] ?? []).length,
    worktreeId
  )
}

async function activate(page: Page, worktreeId: string): Promise<void> {
  await page.locator(`[role="option"][data-worktree-id="${worktreeId}"]`).first().click()
  await page.waitForTimeout(1200)
}

test('ui shots 04', async ({ orcaPage: page, electronApp }) => {
  test.setTimeout(360_000)
  await sizeWindow(electronApp)
  await dismissSetupScriptPrompts(page)
  const mainId = await waitForActiveWorktree(page)
  await ensureTerminalVisible(page)

  // A second workspace through the new-workspace window (Cmd+Shift+N / sidebar), still in English.
  await page.evaluate(async () => window.__store!.getState().updateSettings({ uiLanguage: 'en' }))
  await page.waitForTimeout(1500)
  await openSidebarWorkspaceComposer(page)
  const dialog = page.getByRole('dialog', { name: /Create (Workspace|Worktree)/i })
  await expect(dialog).toBeVisible()
  await dialog.getByPlaceholder(/Type a name/i).fill('passero-ui')
  await dialog.getByRole('button', { name: /Create (Workspace|Worktree)/i }).click()
  await expect(dialog).toBeHidden({ timeout: 20_000 })
  await expect
    .poll(() => page.evaluate(() => window.__store!.getState().activeWorktreeId), {
      timeout: 30_000
    })
    .not.toBe(mainId)
  const childId = (await page.evaluate(() => window.__store!.getState().activeWorktreeId))!
  await page.waitForTimeout(2500)
  notes.push(
    `new workspace from the window (agent left at its default): tabs=${await tabCount(page, childId)}`
  )

  await page.evaluate(async (wrapperPath) => {
    await window.__store!.getState().updateSettings({
      uiLanguage: 'zh',
      theme: 'dark',
      nativeChatProviders: { claude: true, codex: true, pi: true },
      defaultTuiAgent: 'pi',
      agentCmdOverrides: { pi: `"${wrapperPath}"` }
    })
  }, stub.wrapperPath)
  await page.waitForTimeout(1500)

  // Match the prototype's chrome: right sidebar closed, first-run prompts dismissed.
  await page.evaluate(() => window.__store!.getState().setRightSidebarOpen(false))
  for (const name of ['No thanks', '不用了']) {
    const b = page.getByRole('button', { name, exact: true })
    if (await b.isVisible().catch(() => false)) {
      await b.click()
    }
  }
  await escape(page)

  // 1. Global page: no workspace selected.
  await page.evaluate(() => window.__store!.getState().setActiveWorktree(null))
  await page.waitForTimeout(1200)
  await shot(page, 'home')

  // 2. Location menu.
  const nc = newChatPage(page)
  const mainName = await page.evaluate(
    (id) => window.__store!.getState().getKnownWorktreeById(id)?.displayName ?? '',
    mainId
  )
  notes.push(`main workspace name: ${mainName}`)
  await nc
    .getByRole('button', { name: new RegExp(`^${mainName}`) })
    .first()
    .click()
  await page.waitForTimeout(500)
  await shot(page, 'location-menu')
  notes.push(
    `location menu items: ${(await page.getByRole('menuitem').allInnerTexts()).join(' | ')}`
  )

  // 3. Location = 新工作区, menu reopened.
  await page.getByRole('menuitem', { name: /新工作区/ }).click()
  await page.waitForTimeout(800)
  await shot(page, 'location-new-selected')
  await nc
    .getByRole('button', { name: /^新工作区/ })
    .first()
    .click()
  await page.waitForTimeout(500)
  await shot(page, 'location-new')
  await escape(page)

  // 4. Plus menu (fresh page through Cmd+N so the location is main again).
  await page.keyboard.press('ControlOrMeta+N')
  await page.waitForTimeout(1000)
  await nc.getByRole('button', { name: '添加' }).click()
  await page.waitForTimeout(500)
  await shot(page, 'plus-menu')
  notes.push(`plus menu items: ${(await page.getByRole('menuitem').allInnerTexts()).join(' | ')}`)
  await escape(page)

  // 5. Mode menu.
  await nc.getByRole('button', { name: /^聊天/ }).click()
  await page.waitForTimeout(500)
  await shot(page, 'mode-menu')
  notes.push(`mode menu items: ${(await page.getByRole('menuitem').allInnerTexts()).join(' | ')}`)
  await escape(page)

  // 6. Close every tab of the child workspace with Cmd+W: the workspace stays selected and shows the page.
  await activate(page, childId)
  for (let i = 0; i < 6 && (await tabCount(page, childId)) > 0; i++) {
    await page.locator('[data-testid="sortable-tab"]').first().click()
    await page.keyboard.press('ControlOrMeta+W')
    await page.waitForTimeout(700)
    const stop = page.getByRole('button', { name: '停止并关闭' })
    if (await stop.isVisible().catch(() => false)) {
      await stop.click()
      await page.waitForTimeout(700)
    }
  }
  const afterClose = await page.evaluate(() => window.__store!.getState().activeWorktreeId)
  notes.push(
    `after closing all tabs: active=${afterClose === childId ? 'child' : afterClose} tabs=${await tabCount(page, childId)}`
  )
  await shot(page, 'tabs-closed')

  // 7. Re-select the emptied workspace from another one: no terminal is opened.
  await activate(page, mainId)
  await activate(page, childId)
  await page.waitForTimeout(3000)
  notes.push(`re-select emptied workspace after 3 s: tabs=${await tabCount(page, childId)}`)

  // 8. Tab bar plus menu in a workspace with tabs; its New chat item is tried from the child workspace.
  await activate(page, mainId)
  await page
    .getByRole('button', { name: /^(New tab|新标签页)$/ })
    .last()
    .click({ force: true })
  await expect(page.getByRole('menuitem').first()).toBeVisible()
  await page.waitForTimeout(1500)
  await shot(page, 'tabbar-plus')
  await escape(page)
  await activate(page, childId)
  await page
    .getByRole('button', { name: /^(New tab|新标签页)$/ })
    .last()
    .click({ force: true })
  await page.waitForTimeout(800)
  await page
    .getByRole('menuitem', { name: /新对话/ })
    .first()
    .click()
  await page.waitForTimeout(1000)
  notes.push(
    `tab bar New chat: active=${await page.evaluate(() => window.__store!.getState().activeWorktreeId)}`
  )
  await shot(page, 'tabbar-newchat')

  // 9. Cmd+N from the child workspace: the page with this project's main workspace.
  await activate(page, childId)
  await page.keyboard.press('ControlOrMeta+N')
  await page.waitForTimeout(1000)
  await shot(page, 'cmd-n')

  // 10. First message: a chat opens in main.
  const before = await tabCount(page, mainId)
  await nc.getByRole('textbox').first().click()
  await page.keyboard.type('把首页问候语改成按时段挑一句')
  await nc.getByRole('button', { name: '发送' }).click()
  const chat = page.locator('[data-native-chat-root="true"]').last()
  await expect(chat).toBeVisible({ timeout: 30_000 })
  await page.waitForTimeout(3000)
  notes.push(
    `first message: active=${(await page.evaluate(() => window.__store!.getState().activeWorktreeId)) === mainId ? 'main' : 'other'} tabs ${before} -> ${await tabCount(page, mainId)}`
  )
  await shot(page, 'first-message')

  // Behaviour checks (notes only).
  const repoWorktrees = async (): Promise<string[]> =>
    page.evaluate(() => {
      const st = window.__store!.getState()
      return Object.values(st.worktreesByRepo)
        .flat()
        .map((w) => w.id)
    })
  const check = async (label: string, fn: () => Promise<string>): Promise<void> => {
    try {
      notes.push(`${label}: ${await fn()}`)
    } catch (error) {
      const where = await page.evaluate(() => {
        const st = window.__store!.getState()
        return `active=${st.activeWorktreeId} view=${st.activeView} focus=${document.activeElement?.tagName}`
      })
      notes.push(`${label}: ERROR ${String(error).split('\n').slice(0, 3).join(' / ')} [${where}]`)
      await shot(page, `err-${label.replace(/\W+/g, '-')}`)
    }
    await escape(page)
  }
  await check('terminal mode command in main', async () => {
    const b = await tabCount(page, mainId)
    await page.keyboard.press('ControlOrMeta+N')
    await page.waitForTimeout(800)
    await nc.getByRole('button', { name: /^聊天/ }).click()
    await page.getByRole('menuitem', { name: /^终端/ }).click()
    await page.waitForTimeout(400)
    await nc.getByRole('textbox').first().click()
    await page.keyboard.type('echo hi-04')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(3000)
    const a = await page.evaluate(() => window.__store!.getState().activeWorktreeId)
    return `active=${a === mainId ? 'main' : a} tabs ${b} -> ${await tabCount(page, mainId)}`
  })
  await check('plus menu open browser in main', async () => {
    const b = await page.evaluate(
      (id) => (window.__store!.getState().browserTabsByWorktree[id] ?? []).length,
      mainId
    )
    await page.keyboard.press('ControlOrMeta+N')
    await page.waitForTimeout(800)
    await nc.getByRole('button', { name: '添加' }).click()
    await page.getByRole('menuitem', { name: '打开浏览器' }).click()
    await page.waitForTimeout(2500)
    const a = await page.evaluate(
      (id) => (window.__store!.getState().browserTabsByWorktree[id] ?? []).length,
      mainId
    )
    return `browser tabs ${b} -> ${a}`
  })
  await check('Cmd+N inside the focused browser page', async () => {
    await page.waitForTimeout(1500)
    const sent = await electronApp.evaluate(({ webContents }) => {
      const guest = webContents.getAllWebContents().find((w) => w.getType() === 'webview')
      if (!guest) {
        return 'no guest'
      }
      guest.focus()
      guest.sendInputEvent({ type: 'keyDown', keyCode: 'N', modifiers: ['meta'] })
      guest.sendInputEvent({ type: 'char', keyCode: 'n', modifiers: ['meta'] })
      guest.sendInputEvent({ type: 'keyUp', keyCode: 'N', modifiers: ['meta'] })
      return 'sent'
    })
    await page.waitForTimeout(1500)
    const a = await page.evaluate(() => window.__store!.getState().activeWorktreeId)
    return `${sent}; active after=${a === null ? 'null (new chat page)' : a === mainId ? 'main' : a}`
  })
  await check('plus menu open terminal and view changes in main', async () => {
    const b = await tabCount(page, mainId)
    await page.evaluate(() => window.__store!.getState().setActiveWorktree(null))
    await page.waitForTimeout(800)
    await nc.getByRole('button', { name: '添加' }).click()
    await page.getByRole('menuitem', { name: '打开终端' }).click()
    await page.waitForTimeout(2000)
    const t = await tabCount(page, mainId)
    await page.evaluate(() => window.__store!.getState().setActiveWorktree(null))
    await page.waitForTimeout(800)
    await nc.getByRole('button', { name: '添加' }).click()
    await page.getByRole('menuitem', { name: '查看改动' }).click()
    await page.waitForTimeout(1500)
    const rs = await page.evaluate(() => {
      const st = window.__store!.getState()
      return `${st.rightSidebarOpen}/${st.rightSidebarTab}/${st.activeWorktreeId}`
    })
    await page.evaluate(() => window.__store!.getState().setRightSidebarOpen(false))
    return `terminal tabs ${b} -> ${t}; right sidebar open/tab/active=${rs.replace(mainId, 'main')}`
  })
  await check('Cmd+Shift+N opens the new workspace window', async () => {
    await electronApp.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0].webContents
      w.sendInputEvent({ type: 'keyDown', keyCode: 'N', modifiers: ['meta', 'shift'] })
      w.sendInputEvent({ type: 'keyUp', keyCode: 'N', modifiers: ['meta', 'shift'] })
    })
    await page.waitForTimeout(1500)
    const open = await page.evaluate(() => window.__store!.getState().activeModal)
    await escape(page)
    return `activeModal=${open}`
  })
  await check('new workspace + chat prompt', async () => {
    const before = await repoWorktrees()
    await page.evaluate(() => window.__store!.getState().setActiveWorktree(null))
    await page.waitForTimeout(800)
    await nc
      .getByRole('button', { name: new RegExp(`^${mainName}`) })
      .first()
      .click()
    await page.getByRole('menuitem', { name: /新工作区/ }).click()
    await page.waitForTimeout(1200)
    await nc.getByRole('textbox').first().click()
    await page.keyboard.type('new workspace from the greeting page')
    await nc.getByRole('button', { name: '发送' }).click()
    await expect
      .poll(async () => (await repoWorktrees()).length, { timeout: 60_000 })
      .toBeGreaterThan(before.length)
    await page.waitForTimeout(4000)
    const created = (await repoWorktrees()).filter((id) => !before.includes(id))
    await expect(page.locator('[data-native-chat-root="true"]').last()).toContainText(
      'new workspace from the greeting page',
      { timeout: 30_000 }
    )
    return `prompt shown in chat; created=${created.length} active-is-new=${created.includes((await page.evaluate(() => window.__store!.getState().activeWorktreeId))!)} tabs=${await tabCount(page, created[0])}`
  })
  await shot(page, 'new-workspace-chat')
  await check('new workspace send, then leave before it exists', async () => {
    const before = await repoWorktrees()
    await page.evaluate(() => window.__store!.getState().setActiveWorktree(null))
    await page.waitForTimeout(800)
    await nc
      .getByRole('button', { name: new RegExp(`^${mainName}`) })
      .first()
      .click()
    await page.getByRole('menuitem', { name: /新工作区/ }).click()
    await page.waitForTimeout(1000)
    await nc.getByRole('textbox').first().click()
    await page.keyboard.type('started while I was away')
    await nc.getByRole('button', { name: '发送' }).click()
    await page.waitForTimeout(150)
    await activate(page, mainId)
    await expect
      .poll(async () => (await repoWorktrees()).length, { timeout: 60_000 })
      .toBeGreaterThan(before.length)
    const created = (await repoWorktrees()).find((id) => !before.includes(id))!
    await expect.poll(() => tabCount(page, created), { timeout: 30_000 }).toBeGreaterThan(0)
    await page.waitForTimeout(1500)
    const a = await page.evaluate(() => window.__store!.getState().activeWorktreeId)
    return `active=${a === mainId ? 'main (stayed)' : a === created ? 'new (pulled back)' : a} new workspace tabs=${await tabCount(page, created)}`
  })
  await check('new workspace + terminal command', async () => {
    const before = await repoWorktrees()
    await page.evaluate(() => window.__store!.getState().setActiveWorktree(null))
    await page.waitForTimeout(800)
    await nc
      .getByRole('button', { name: new RegExp(`^${mainName}`) })
      .first()
      .click()
    await page.getByRole('menuitem', { name: /新工作区/ }).click()
    await page.waitForTimeout(800)
    await nc.getByRole('button', { name: /^聊天/ }).click()
    await page.getByRole('menuitem', { name: /^终端/ }).click()
    await page.waitForTimeout(400)
    await nc.getByRole('textbox').first().click()
    await page.keyboard.type('echo new-ws-04')
    await page.keyboard.press('Enter')
    await expect
      .poll(async () => (await repoWorktrees()).length, { timeout: 60_000 })
      .toBeGreaterThan(before.length)
    const created = (await repoWorktrees()).find((id) => !before.includes(id))!
    await expect.poll(() => tabCount(page, created), { timeout: 30_000 }).toBeGreaterThan(0)
    await page.waitForTimeout(1500)
    const titles = await page.evaluate(
      (id) =>
        (window.__store!.getState().unifiedTabsByWorktree[id] ?? []).map((t) => t.contentType),
      created
    )
    return `tabs in new workspace=${titles.join(',')}`
  })

  // 11. Light theme and 1280x800.
  await page.evaluate(() => window.__store!.getState().setActiveWorktree(null))
  await page.evaluate(async () => window.__store!.getState().updateSettings({ theme: 'light' }))
  await shot(page, 'home-light', true)
  await page.evaluate(async () => window.__store!.getState().updateSettings({ theme: 'dark' }))
  await sizeWindow(electronApp, 1280, 800)
  await shot(page, 'home-1280', true)

  fs.writeFileSync(path.join(SHOT_DIR, 'notes.txt'), `${notes.join('\n')}\n`)
})
