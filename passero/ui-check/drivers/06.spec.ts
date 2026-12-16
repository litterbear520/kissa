// UI check driver 06: shoots the composer states into SHOT_DIR (run by ../shoot.sh).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from '../../../tests/e2e/desktop/electron-fixtures/orca-app'
import {
  ensureTerminalVisible,
  waitForActiveWorktree
} from '../../../tests/e2e/desktop/renderer-probes/store'
import { dismissSetupScriptPrompts } from '../../../tests/e2e/workspaces/sidebar/sidebar-setup-prompt'
import { capture } from './capture'
import { claimNewWindow, findPageByWindowKeyLoose } from './window-lookup'

const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'shots06')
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

async function shot(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(900)
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  await capture(page, { path: path.join(SHOT_DIR, `passero-${name}.png`) })
}

const chatRoot = (page: Page) => page.locator('[data-native-chat-root="true"]').last()
const plus = (page: Page) => chatRoot(page).locator('[data-passero-plus-menu]').last()

async function openPlus(page: Page, trigger = plus(page)): Promise<void> {
  await trigger.click()
  await expect(page.getByRole('menu').last()).toBeVisible({ timeout: 10_000 })
  await page.waitForTimeout(400)
}

async function menuState(page: Page): Promise<string> {
  return page
    .getByRole('menuitem')
    .evaluateAll((items) =>
      items
        .map(
          (i) =>
            `${i.textContent?.trim()}${i.getAttribute('aria-disabled') === 'true' || i.hasAttribute('data-disabled') ? '(off)' : ''}`
        )
        .join(' | ')
    )
}

async function storeSummary(page: Page, wt: string): Promise<string> {
  return page.evaluate((id) => {
    const s = window.__store!.getState()
    const tabs = (s.unifiedTabsByWorktree[id] ?? []).map((t) => t.contentType)
    return `tabs=[${tabs.join(',')}] rightSidebar=${s.rightSidebarOpen}:${s.rightSidebarTab}`
  }, wt)
}

async function pickItem(page: Page, name: RegExp): Promise<void> {
  await page.getByRole('menuitem', { name }).click()
  await page.waitForTimeout(1500)
}

async function backToChat(page: Page): Promise<void> {
  await page
    .getByRole('button', { name: /Pi Chat 关闭选项卡/ })
    .first()
    .click()
  await page.waitForTimeout(800)
}

async function startPiChat(page: Page): Promise<void> {
  await page
    .getByRole('button', { name: /^(New tab|新标签页)$/ })
    .last()
    .click({ force: true })
  const piItem = page.getByRole('menuitem', { name: /^Pi(?:\s|$|（)/i }).first()
  await expect(piItem).toBeVisible({ timeout: 30_000 })
  await piItem.click({ force: true })
  await expect(chatRoot(page)).toBeVisible({ timeout: 30_000 })
}

test('ui shots 06', async ({ orcaPage: page, electronApp }) => {
  test.setTimeout(420_000)
  await sizeWindow(electronApp)
  await dismissSetupScriptPrompts(page)
  const wt = await waitForActiveWorktree(page)
  await ensureTerminalVisible(page)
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
  await page.evaluate(() => window.__store!.getState().setRightSidebarOpen(false))
  for (const name of ['No thanks', '不用了']) {
    const b = page.getByRole('button', { name, exact: true })
    if (await b.isVisible().catch(() => false)) {
      await b.click()
    }
  }
  // One exchange so the composer holds a live session.
  await startPiChat(page)
  // The chat stays unsent: the shot only needs the composer.
  await page.waitForTimeout(2500)
  notes.push(
    `empty chat text: ${(await chatRoot(page).innerText()).replace(/\s+/g, ' ').slice(0, 200)}`
  )
  await page.mouse.move(700, 300)
  await shot(page, 'empty-chat')
  await page.mouse.move(700, 300)
  await page.waitForTimeout(600)
  await shot(page, 'chat-composer')

  await openPlus(page)
  notes.push(`chat menu: ${await menuState(page)}`)
  await shot(page, 'chat-plus-menu')
  await page.keyboard.press('Escape')

  // Never show a native file dialog on the desktop: count the calls and cancel them.
  await electronApp.evaluate(({ dialog }) => {
    const g = globalThis as unknown as { __ui06Dialogs: number }
    g.__ui06Dialogs = 0
    dialog.showOpenDialog = (async () => {
      g.__ui06Dialogs += 1
      return { canceled: true, filePaths: [] }
    }) as typeof dialog.showOpenDialog
  })

  await openPlus(page)
  await pickItem(page, /添加文件或图片/)
  notes.push(
    `attach -> dialogs=${await electronApp.evaluate(() => (globalThis as unknown as { __ui06Dialogs: number }).__ui06Dialogs)}`
  )

  notes.push(`before actions: ${await storeSummary(page, wt)}`)
  await openPlus(page)
  await pickItem(page, /打开终端/)
  notes.push(`after open terminal: ${await storeSummary(page, wt)}`)
  await shot(page, 'after-open-terminal')
  await backToChat(page)
  await openPlus(page)
  await pickItem(page, /打开浏览器/)
  notes.push(`after open browser: ${await storeSummary(page, wt)}`)
  await shot(page, 'after-open-browser')
  await backToChat(page)
  await openPlus(page)
  await pickItem(page, /查看改动/)
  notes.push(`after view changes: ${await storeSummary(page, wt)}`)
  await shot(page, 'after-view-changes')
  await page.evaluate(() => window.__store!.getState().setRightSidebarOpen(false))
  await backToChat(page)

  // 1280×800 and a narrow window.
  await sizeWindow(electronApp, 1280, 800)
  await page.waitForTimeout(800)
  await openPlus(page)
  await shot(page, 'chat-plus-menu-1280')
  await page.keyboard.press('Escape')
  await sizeWindow(electronApp, 900, 800)
  await page.waitForTimeout(800)
  await shot(page, 'chat-composer-900')
  await sizeWindow(electronApp)

  // Light theme.
  await page.evaluate(async () => window.__store!.getState().updateSettings({ theme: 'light' }))
  await page.waitForTimeout(1200)
  await openPlus(page)
  await shot(page, 'chat-plus-menu-light')
  await page.keyboard.press('Escape')
  await page.evaluate(async () => window.__store!.getState().updateSettings({ theme: 'dark' }))
  await page.waitForTimeout(800)

  // The chat in its own tab window.
  const chatTabId = await page.evaluate((id) => {
    const tabs = window.__store!.getState().unifiedTabsByWorktree[id] ?? []
    return tabs.find((t) => t.contentType !== 'terminal' && t.contentType !== 'browser')?.id ?? null
  }, wt)
  notes.push(`chat unified tab: ${chatTabId}`)
  if (chatTabId) {
    const key = await claimNewWindow(page, {
      kind: 'tab',
      hostId: 'local',
      workspaceKey: wt,
      tabId: chatTabId
    })
    const tabPage = await findPageByWindowKeyLoose(electronApp, key)
    await sizeWindow(electronApp)
    await tabPage.waitForTimeout(2500)
    const tabPlus = tabPage.locator('[data-passero-plus-menu]').last()
    notes.push(`tab window plus count=${await tabPlus.count()}`)
    if (await tabPlus.count()) {
      await openPlus(tabPage, tabPlus)
      notes.push(`tab window menu: ${await menuState(tabPage)}`)
      await shot(tabPage, 'tab-window-plus-menu')
      await pickItem(tabPage, /打开终端/)
      notes.push(
        `tab window after open terminal: main ${await storeSummary(page, wt)} | tab window ${await storeSummary(tabPage, wt)} | windows=${electronApp.windows().length}`
      )
      await shot(tabPage, 'tab-window-after-open-terminal')
      await shot(page, 'main-after-tab-window-terminal')
    }
  }

  // The greeting page (no workspace selected) with its + menu open.
  await page.evaluate(() => window.__store!.getState().setActiveWorktree(null))
  await page.waitForTimeout(1500)
  const greetingPlus = page.locator('[data-passero-plus-menu]').last()
  await openPlus(page, greetingPlus)
  notes.push(`greeting menu: ${await menuState(page)}`)
  await shot(page, 'greeting-plus-menu')
  await page.keyboard.press('Escape')

  fs.writeFileSync(path.join(SHOT_DIR, 'notes.txt'), `${notes.join('\n')}\n`)
})
