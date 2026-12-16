// UI check driver 12: shoots the web and phone empty workspace states into SHOT_DIR (run by ../shoot.sh).
import { execFileSync } from 'node:child_process'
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

const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'shots12')
const BASE_RUN = process.env.BASE_RUN === '1'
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

async function sizeWindows(app: ElectronApplication, w = 1440, h = 900): Promise<void> {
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
  await page.mouse.move(1300, 860)
  await page.waitForTimeout(800)
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  await capture(page, { path: path.join(SHOT_DIR, `passero-${name}.png`) })
}

async function escape(page: Page): Promise<void> {
  await page.keyboard.press('Escape')
  await page.waitForTimeout(250)
}

function newChatPage(page: Page) {
  return page.locator('.max-w-\\[720px\\]').last()
}

async function tabs(page: Page, worktreeId: string): Promise<string> {
  return page.evaluate((id) => {
    const s = window.__store!.getState()
    const unified = (s.unifiedTabsByWorktree[id] ?? []).map((t) => t.contentType)
    const terminals = (s.tabsByWorktree[id] ?? []).length
    return `tabs=[${unified.join(',')}] terminals=${terminals}`
  }, worktreeId)
}

async function worktreeIdByPath(page: Page, suffix: string): Promise<string | null> {
  return page.evaluate((end) => {
    const s = window.__store!.getState()
    const all = Object.values(s.worktreesByRepo).flat()
    return all.find((w) => w.path.endsWith(end))?.id ?? null
  }, suffix)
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

async function openWebClient(app: ElectronApplication, desktop: Page): Promise<Page> {
  const offer = await desktop.evaluate(async () =>
    window.api.mobile.getRuntimePairingUrl({ address: '127.0.0.1', rotate: true })
  )
  if (!offer.webClientUrl) {
    throw new Error(`no web client URL: ${JSON.stringify({ ...offer, pairingUrl: undefined })}`)
  }
  const pagePromise = app.waitForEvent('window')
  await app.evaluate(
    async ({ BrowserWindow }, { url, partition }) => {
      const win = new BrowserWindow({
        width: 1440,
        height: 900,
        show: false,
        webPreferences: { contextIsolation: true, nodeIntegration: false, partition, sandbox: true }
      })
      await win.loadURL(url)
    },
    { url: offer.webClientUrl, partition: `p12-web-${Date.now()}` }
  )
  const page = await pagePromise
  await page.locator('[data-worktree-sidebar]').waitFor({ state: 'visible', timeout: 60_000 })
  return page
}

async function check(page: Page, label: string, fn: () => Promise<string>): Promise<void> {
  try {
    notes.push(`${label}: ${await fn()}`)
  } catch (error) {
    notes.push(`${label}: ERROR ${String(error).split('\n').slice(0, 3).join(' / ')}`)
    await shot(page, `err-${label.replace(/\W+/g, '-')}`).catch(() => undefined)
  }
  await escape(page).catch(() => undefined)
}

test('ui shots 12', async ({ orcaPage: desktop, electronApp }) => {
  test.setTimeout(480_000)
  await sizeWindows(electronApp)
  await dismissSetupScriptPrompts(desktop)
  const mainId = await waitForActiveWorktree(desktop)
  await ensureTerminalVisible(desktop)
  await desktop.evaluate(async () =>
    window.__store!.getState().updateSettings({ uiLanguage: 'en' })
  )
  await desktop.waitForTimeout(1000)
  // Never show a native file dialog on the desktop: count the calls and cancel them.
  await electronApp.evaluate(({ dialog }) => {
    const g = globalThis as unknown as { __ui12Dialogs: number }
    g.__ui12Dialogs = 0
    dialog.showOpenDialog = (async () => {
      g.__ui12Dialogs += 1
      return { canceled: true, filePaths: [] }
    }) as typeof dialog.showOpenDialog
  })
  const dialogs = (): Promise<number> =>
    electronApp.evaluate(() => (globalThis as unknown as { __ui12Dialogs: number }).__ui12Dialogs)

  // Two git worktrees made outside Orca, so neither window has ever opened them.
  const repoPath = await desktop.evaluate(() => window.__store!.getState().repos[0]!.path)
  const parent = path.dirname(repoPath)
  for (const name of ['fresh-web', 'fresh-desk', 'fresh-web-2']) {
    execFileSync('git', [
      '-C',
      repoPath,
      'worktree',
      'add',
      '-q',
      '-b',
      name,
      path.join(parent, name)
    ])
  }
  await desktop.evaluate(async () => window.__store!.getState().fetchAllWorktrees())
  await desktop.waitForTimeout(1500)
  notes.push(
    `desktop ids: fresh-web=${await worktreeIdByPath(desktop, 'fresh-web')} fresh-desk=${await worktreeIdByPath(desktop, 'fresh-desk')}`
  )

  const web = await openWebClient(electronApp, desktop)
  await sizeWindows(electronApp)
  notes.push(
    `web client: __ORCA_WEB_CLIENT__=${await web.evaluate(() => Boolean(Reflect.get(window, '__ORCA_WEB_CLIENT__')))}`
  )
  await web.evaluate(async () => window.__store!.getState().fetchAllWorktrees())
  await web.waitForTimeout(1500)
  const webFresh = await worktreeIdByPath(web, 'fresh-web')
  const webFresh2 = await worktreeIdByPath(web, 'fresh-web-2')
  notes.push(`web ids: fresh-web=${webFresh} fresh-web-2=${webFresh2} main=${mainId}`)
  web.on('console', (msg) => {
    const text = msg.text()
    if (/terminal|seed|bootstrap|initial/i.test(text)) {
      notes.push(`  [web console ${msg.type()}] ${text.slice(0, 200)}`)
    }
  })
  const probe = async (label: string): Promise<void> => {
    const deskId = await worktreeIdByPath(desktop, 'fresh-web')
    notes.push(
      `  probe ${label}: web ${await tabs(web, webFresh!)}; desktop ${deskId ? await tabs(desktop, deskId) : 'none'}`
    )
  }

  // W1. The web client selects a never-opened workspace from its sidebar.
  await check(web, 'web: select never-opened workspace, after 6 s', async () => {
    await web
      .locator(`[role="option"][data-worktree-id="${webFresh}"]`)
      .first()
      .click({ force: true })
    await web.waitForTimeout(6000)
    const active = await web.evaluate(() => window.__store!.getState().activeWorktreeId)
    const hostTabs = await tabs(desktop, (await worktreeIdByPath(desktop, 'fresh-web'))!)
    return `active=${active === webFresh ? 'fresh-web' : active} web ${await tabs(web, webFresh!)}; desktop ${hostTabs}`
  })
  if (BASE_RUN) {
    await shot(web, 'base-web-empty-workspace')
    fs.writeFileSync(path.join(SHOT_DIR, 'notes.txt'), `${notes.join('\n')}\n`)
    return
  }

  await web.waitForTimeout(6000)
  await probe('after 12 s')
  // Shot settings, as in driver 04.
  await desktop.evaluate(async (wrapperPath) => {
    await window.__store!.getState().updateSettings({
      uiLanguage: 'zh',
      theme: 'dark',
      nativeChatProviders: { claude: true, codex: true, pi: true },
      defaultTuiAgent: 'pi',
      agentCmdOverrides: { pi: `"${wrapperPath}"` }
    })
  }, stub.wrapperPath)
  await desktop.waitForTimeout(2000)
  await probe('after desktop settings')
  await web.evaluate(async () =>
    window.__store!.getState().updateSettings({ uiLanguage: 'zh', theme: 'dark' })
  )
  await web.waitForTimeout(1500)
  await probe('after web settings')
  for (const page of [desktop, web]) {
    await dismissSetupScriptPrompts(page).catch(() => undefined)
    await page.evaluate(() => window.__store!.getState().setRightSidebarOpen(false))
    for (const name of ['No thanks', '不用了', '知道了', 'Got it']) {
      const b = page.getByRole('button', { name, exact: true })
      if (await b.isVisible().catch(() => false)) {
        await b.click()
      }
    }
    await escape(page)
  }
  await probe('after prompts dismissed')
  notes.push(
    `web language after the desktop switch: ${await web.evaluate(() => window.__store!.getState().settings?.uiLanguage)}`
  )

  // W2. The empty workspace on the web shows the greeting page under its tab bar.
  await web
    .locator(`[role="option"][data-worktree-id="${webFresh}"]`)
    .first()
    .click({ force: true })
  await web.waitForTimeout(1500)
  await probe('after clicking the active row again')
  await shot(web, 'web-empty-workspace')

  // W3. The composer's + menu on that page, then every item tried, closing what each one opens.
  const nc = newChatPage(web)
  const plus = () => nc.locator('[data-passero-plus-menu]').first()
  const itemOff = async (name: RegExp): Promise<boolean> => {
    const item = web.getByRole('menuitem', { name })
    return (
      (await item.getAttribute('aria-disabled')) === 'true' ||
      (await item.getAttribute('data-disabled')) !== null
    )
  }
  const closeAll = async (): Promise<string> => {
    for (let i = 0; i < 6; i++) {
      const left = await web.evaluate(
        (id) => (window.__store!.getState().unifiedTabsByWorktree[id] ?? []).length,
        webFresh
      )
      if (left === 0) {
        break
      }
      await web.locator('[data-tab-id]').first().click({ force: true })
      await web.keyboard.press('ControlOrMeta+W')
      await web.waitForTimeout(900)
      for (const name of ['停止并关闭', '关闭']) {
        const b = web.getByRole('button', { name, exact: true })
        if (await b.isVisible().catch(() => false)) {
          await b.click()
          await web.waitForTimeout(700)
        }
      }
    }
    await web.waitForTimeout(1500)
    const active = await web.evaluate(() => window.__store!.getState().activeWorktreeId)
    return `active=${active === webFresh ? 'fresh-web' : active} ${await tabs(web, webFresh!)}`
  }
  await check(web, 'web: + menu items', async () => {
    await plus().click()
    await expect(web.getByRole('menu').last()).toBeVisible({ timeout: 10_000 })
    await web.waitForTimeout(400)
    await shot(web, 'web-plus-menu')
    return menuState(web)
  })
  await check(web, 'web: + add file or image (workspace with no session yet)', async () => {
    await plus().click()
    const chooser = web.waitForEvent('filechooser', { timeout: 3000 }).then(
      () => 'file chooser opened',
      () => 'no file chooser'
    )
    await web.getByRole('menuitem', { name: /添加文件或图片/ }).click()
    return chooser
  })
  await check(web, 'web: + view changes', async () => {
    await plus().click()
    if (await itemOff(/查看改动/)) {
      return 'disabled (greyed out)'
    }
    await web.getByRole('menuitem', { name: /查看改动/ }).click()
    await web.waitForTimeout(1500)
    const s = await web.evaluate(() => {
      const st = window.__store!.getState()
      return `rightSidebar=${st.rightSidebarOpen}:${st.rightSidebarTab}`
    })
    await web.evaluate(() => window.__store!.getState().setRightSidebarOpen(false))
    return s
  })
  await check(web, 'web: + open terminal', async () => {
    await plus().click()
    if (await itemOff(/打开终端/)) {
      return 'disabled (greyed out)'
    }
    await web.getByRole('menuitem', { name: /打开终端/ }).click()
    await web.waitForTimeout(3000)
    await shot(web, 'web-after-open-terminal')
    return tabs(web, webFresh!)
  })

  // W4. Close every tab of that workspace on the web: it stays selected and shows the greeting page.
  await check(web, 'web: close every tab (terminal)', async () => {
    const r = await closeAll()
    await shot(web, 'web-tabs-closed')
    return r
  })
  await check(web, 'web: + open browser', async () => {
    await plus().click()
    if (await itemOff(/打开浏览器/)) {
      return 'disabled (greyed out)'
    }
    await web.getByRole('menuitem', { name: /打开浏览器/ }).click()
    await web.waitForTimeout(2500)
    return `clicked; ${await tabs(web, webFresh!)}`
  })
  await check(web, 'web: close every tab (browser)', closeAll)

  // W5. Re-select it from another workspace: still no terminal.
  await check(web, 'web: re-select the emptied workspace, after 5 s', async () => {
    await web
      .locator(`[role="option"][data-worktree-id="${mainId}"]`)
      .first()
      .click({ force: true })
    await web.waitForTimeout(1500)
    await web
      .locator(`[role="option"][data-worktree-id="${webFresh}"]`)
      .first()
      .click({ force: true })
    await web.waitForTimeout(5000)
    return tabs(web, webFresh!)
  })

  // W6. The tab bar + menu in a workspace with tabs starts with New chat.
  await check(web, 'web: tab bar + menu', async () => {
    await web
      .locator(`[role="option"][data-worktree-id="${mainId}"]`)
      .first()
      .click({ force: true })
    await web.waitForTimeout(1500)
    await web
      .getByRole('button', { name: /^(New tab|新标签页)$/ })
      .last()
      .click({ force: true })
    await expect(web.getByRole('menuitem').first()).toBeVisible()
    await web.waitForTimeout(1200)
    await shot(web, 'web-tabbar-plus')
    return menuState(web)
  })

  // W7. The sidebar's New session row on the web opens the greeting page, not the new-workspace window.
  await check(web, 'web: sidebar new session', async () => {
    await web
      .getByRole('button', { name: /^新会话/ })
      .first()
      .click({ force: true })
    await web.waitForTimeout(1500)
    const s = await web.evaluate(() => {
      const st = window.__store!.getState()
      return `active=${st.activeWorktreeId} modal=${st.activeModal ?? 'none'}`
    })
    await shot(web, 'web-home')
    return s
  })

  await check(web, 'web: + add file or image on the home page (main has a session)', async () => {
    const buttons = await nc
      .locator('[data-composer-actions] button')
      .evaluateAll((els) =>
        els.map((e) => e.getAttribute('aria-label') ?? e.textContent?.trim() ?? '?').join(' | ')
      )
    notes.push(
      `  web greeting composer action buttons: ${buttons || 'none'}; host dialogs so far=${await dialogs()}`
    )
    await web.evaluate(() => {
      const g = window as unknown as { __fileInputClicks: number }
      g.__fileInputClicks = 0
      const original = HTMLInputElement.prototype.click
      HTMLInputElement.prototype.click = function (this: HTMLInputElement) {
        if (this.type === 'file') {
          g.__fileInputClicks += 1
          return
        }
        original.call(this)
      }
    })
    await plus().click()
    await web.getByRole('menuitem', { name: /添加文件或图片/ }).click()
    await web.waitForTimeout(1000)
    notes.push(
      `  web file input clicks after + menu attach: ${await web.evaluate(() => (window as unknown as { __fileInputClicks: number }).__fileInputClicks)}`
    )
    await plus().click()
    const chooser = web.waitForEvent('filechooser', { timeout: 3000 }).then(
      () => 'file chooser opened',
      () => 'no file chooser'
    )
    await web.getByRole('menuitem', { name: /添加文件或图片/ }).click()
    return chooser
  })

  // W8. A second never-opened workspace, with the shot settings on.
  await check(web, 'web: select second never-opened workspace, after 6 s', async () => {
    await web
      .locator(`[role="option"][data-worktree-id="${webFresh2}"]`)
      .first()
      .click({ force: true })
    await web.waitForTimeout(6000)
    return tabs(web, webFresh2!)
  })

  // W9. New workspace from the web's new-workspace window with Blank terminal: the user's choice still opens a terminal.
  await check(web, 'web: new workspace window, blank terminal', async () => {
    await web.evaluate(async () =>
      window.__store!.getState().updateSettings({ defaultTuiAgent: 'blank' })
    )
    await web.waitForTimeout(1000)
    await web.evaluate(() =>
      window.__store!.getState().openModal('new-workspace-composer', { telemetrySource: 'sidebar' })
    )
    const dialog = web.getByRole('dialog').last()
    await expect(dialog).toBeVisible({ timeout: 10_000 })
    await dialog.getByRole('textbox').first().fill('web-blank')
    const agentText = (await dialog.innerText()).replace(/\s+/g, ' ').slice(0, 300)
    await web.keyboard.press('Escape')
    await web.waitForTimeout(300)
    if (await dialog.isVisible()) {
      await dialog.getByRole('textbox').first().click()
      await web.keyboard.press('ControlOrMeta+Enter')
    }
    await expect(dialog).toBeHidden({ timeout: 30_000 })
    await web.waitForTimeout(6000)
    const id = await web.evaluate(() => window.__store!.getState().activeWorktreeId)
    return `dialog text: ${agentText} || created active=${id} ${id ? await tabs(web, id) : ''}`
  })

  // W10. Web greeting page: location New workspace, Terminal mode, one command. Count the terminals the new workspace ends with.
  await check(web, 'web: greeting new workspace in terminal mode', async () => {
    await web.evaluate(() => window.__store!.getState().setActiveWorktree(null))
    await web.waitForTimeout(1200)
    const page = newChatPage(web)
    const loc = page.getByRole('button', { name: /^main/ }).first()
    await loc.click()
    await web.getByRole('menuitem', { name: /新工作区/ }).click()
    await web.waitForTimeout(500)
    await page.getByRole('button', { name: /^聊天/ }).click()
    await web.getByRole('menuitem', { name: /^终端/ }).click()
    await web.waitForTimeout(400)
    const before = await web.evaluate(
      () => Object.values(window.__store!.getState().worktreesByRepo).flat().length
    )
    await page.getByRole('textbox').first().click()
    await web.keyboard.type('echo hi-12')
    await web.keyboard.press('Enter')
    await expect
      .poll(
        () =>
          web.evaluate(
            () => Object.values(window.__store!.getState().worktreesByRepo).flat().length
          ),
        { timeout: 60_000 }
      )
      .toBeGreaterThan(before)
    await web.waitForTimeout(10_000)
    const id = await web.evaluate(() => window.__store!.getState().activeWorktreeId)
    await shot(web, 'web-greeting-new-workspace-terminal')
    const deskId = id
      ? await desktop.evaluate(
          (wid) => window.__store!.getState().getKnownWorktreeById(wid)?.id ?? null,
          id
        )
      : null
    return `active=${id?.split('/').pop()} web ${id ? await tabs(web, id) : ''}; desktop ${deskId ? await tabs(desktop, deskId) : 'unknown'}`
  })

  // Desktop, same states for comparison.
  await desktop.evaluate(async () =>
    window.__store!.getState().updateSettings({ defaultTuiAgent: 'pi' })
  )
  const deskFresh = (await worktreeIdByPath(desktop, 'fresh-desk'))!
  await dismissSetupScriptPrompts(desktop).catch(() => undefined)
  await escape(desktop)
  const card = desktop.locator('[data-setup-script-prompt-layer]')
  if (await card.isVisible().catch(() => false)) {
    await card.getByRole('button').first().click()
    await desktop.waitForTimeout(500)
  }
  notes.push(
    `desktop setup card visible before the click: ${await card.isVisible().catch(() => false)}`
  )
  await check(desktop, 'desktop: select never-opened workspace, after 4 s', async () => {
    await desktop
      .locator(`[role="option"][data-worktree-id="${deskFresh}"]`)
      .first()
      .click({ force: true })
    await desktop.waitForTimeout(4000)
    await shot(desktop, 'desktop-empty-workspace')
    return tabs(desktop, deskFresh)
  })
  await desktop.evaluate(() => window.__store!.getState().setActiveWorktree(null))
  await desktop.waitForTimeout(1200)
  await shot(desktop, 'desktop-home')
  await check(desktop, 'desktop: + add file or image on the home page', async () => {
    const before = await dialogs()
    const buttons = await newChatPage(desktop)
      .locator('[data-composer-actions] button')
      .evaluateAll((els) =>
        els.map((e) => e.getAttribute('aria-label') ?? e.textContent?.trim() ?? '?').join(' | ')
      )
    await newChatPage(desktop).locator('[data-passero-plus-menu]').first().click()
    await desktop.getByRole('menuitem', { name: /添加文件或图片/ }).click()
    await desktop.waitForTimeout(1500)
    return `composer action buttons: ${buttons || 'none'}; dialogs ${before} -> ${await dialogs()}`
  })

  fs.writeFileSync(path.join(SHOT_DIR, 'notes.txt'), `${notes.join('\n')}\n`)
})
