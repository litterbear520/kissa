// UI check driver 16: shoots the paired host greeting and + menu states into SHOT_DIR (run by ../shoot.sh).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { failCheckAtEnd, steadyApp, steadyPage, test } from './fixture'
import {
  ensureTerminalVisible,
  waitForActiveWorktree
} from '../../../tests/e2e/desktop/renderer-probes/store'
import { dismissSetupScriptPrompts } from '../../../tests/e2e/workspaces/sidebar/sidebar-setup-prompt'
import { capture } from './capture'
import {
  createRuntimeDesktopPairingOffer,
  launchPairedElectronClient
} from '../../../tests/e2e/remote/paired-runtime/client-hosts/paired-electron-client'

const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'shots16')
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

// Recent's rows sort by last activity, and the sessions started here act within the same moments.
const RECENT_ROWS =
  '[data-passero-recent] > :not([data-passero-recent-heading]):not([data-passero-recent-row="view-all"])'

async function shot(page: Page, name: string): Promise<void> {
  await page.mouse.move(1300, 860)
  await page.waitForTimeout(800)
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  await capture(page, {
    path: path.join(SHOT_DIR, `passero-${name}.png`),
    mask: [page.locator(RECENT_ROWS)]
  })
}

async function escape(page: Page): Promise<void> {
  await page.keyboard.press('Escape')
  await page.waitForTimeout(250)
}

function newChatPage(page: Page) {
  return page.locator('.max-w-\\[720px\\]').last()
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
  if (!offer.available || !offer.webClientUrl) {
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
    { url: offer.webClientUrl, partition: `p16-web-${Date.now()}` }
  )
  const page = await pagePromise
  await page.locator('[data-worktree-sidebar]').waitFor({ state: 'visible', timeout: 60_000 })
  await steadyPage(page)
  return page
}

async function check(page: Page, label: string, fn: () => Promise<string>): Promise<void> {
  try {
    notes.push(`${label}: ${await fn()}`)
  } catch (error) {
    failCheckAtEnd(label, error)
    notes.push(`${label}: ERROR ${String(error).split('\n').slice(0, 3).join(' / ')}`)
    await shot(page, `err-${label.replace(/\W+/g, '-')}`).catch(() => undefined)
  }
  await escape(page).catch(() => undefined)
}

async function tabsAt(page: Page, worktreePath: string): Promise<string> {
  return page.evaluate((p) => {
    const s = window.__store!.getState()
    const w = Object.values(s.worktreesByRepo)
      .flat()
      .find((x) => x.path === p)
    if (!w) {
      return 'unknown workspace'
    }
    const unified = (s.unifiedTabsByWorktree[w.id] ?? []).map((t) => t.contentType)
    const terminals = (s.tabsByWorktree[w.id] ?? []).length
    return `tabs=[${unified.join(',')}] terminals=${terminals}`
  }, worktreePath)
}

async function shotSettings(page: Page, wrapperPath?: string): Promise<void> {
  await page.evaluate(async (wrapper) => {
    await window.__store!.getState().updateSettings({
      uiLanguage: 'zh',
      theme: 'dark',
      ...(wrapper
        ? {
            nativeChatProviders: { claude: true, codex: true, pi: true },
            defaultTuiAgent: 'pi',
            agentCmdOverrides: { pi: `"${wrapper}"` }
          }
        : {})
    })
  }, wrapperPath)
  await page.waitForTimeout(1500)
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

async function goHome(page: Page): Promise<void> {
  await page.evaluate(() => window.__store!.getState().setActiveWorktree(null))
  await page.waitForTimeout(1500)
}

async function plusMenu(page: Page, name: string): Promise<string> {
  await newChatPage(page).locator('[data-passero-plus-menu]').first().click()
  await expect(page.getByRole('menu').last()).toBeVisible({ timeout: 10_000 })
  await page.waitForTimeout(400)
  if (name) {
    await shot(page, name)
  }
  return menuState(page)
}

async function pickNewWorkspace(page: Page): Promise<void> {
  const nc = newChatPage(page)
  if (
    await nc
      .getByRole('button', { name: /^新工作区/ })
      .first()
      .isVisible()
      .catch(() => false)
  ) {
    return
  }
  await nc.getByRole('button', { name: /^main/ }).first().click()
  await page.getByRole('menuitem', { name: /新工作区/ }).click()
  await page.waitForTimeout(500)
}

// Send one message from the greeting with location New workspace; report the new workspace's tabs.
async function greetingCreate(
  client: Page,
  host: Page,
  mode: 'chat' | 'terminal',
  text: string,
  shotName: string
): Promise<string> {
  await goHome(client)
  await pickNewWorkspace(client)
  const nc = newChatPage(client)
  if (mode === 'terminal') {
    await nc.getByRole('button', { name: /^聊天/ }).click()
    await client.getByRole('menuitem', { name: /^终端/ }).click()
    await client.waitForTimeout(400)
  }
  const count = () =>
    client.evaluate(() => Object.values(window.__store!.getState().worktreesByRepo).flat().length)
  const before = await count()
  await nc.getByRole('textbox').first().click()
  await client.keyboard.type(text)
  await client.keyboard.press('Enter')
  await expect.poll(count, { timeout: 90_000 }).toBeGreaterThan(before)
  await client.waitForTimeout(12_000)
  const id = await client.evaluate(() => window.__store!.getState().activeWorktreeId)
  const p = id
    ? await client.evaluate(
        (wid) => window.__store!.getState().getKnownWorktreeById(wid)?.path ?? null,
        id
      )
    : null
  // The approval card's focus ring shows only when focus landed there before the shot; drop it either way.
  await client.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
  })
  await shot(client, shotName)
  return `path=${p?.split('/').pop()} client ${p ? await tabsAt(client, p) : '?'}; host ${p ? await tabsAt(host, p) : '?'}`
}

test('ui shots 16', async ({ orcaPage: desktop, electronApp }, testInfo) => {
  test.setTimeout(600_000)
  for (const f of [
    '/tmp/ui16-count-web.txt',
    '/tmp/ui16-count-paired.txt',
    '/tmp/ui16-count-away.txt'
  ]) {
    fs.rmSync(f, { force: true })
  }
  const runs = (f: string): number =>
    fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).length : 0
  await sizeWindows(electronApp)
  await dismissSetupScriptPrompts(desktop)
  await waitForActiveWorktree(desktop)
  await ensureTerminalVisible(desktop)
  await electronApp.evaluate(({ dialog }) => {
    const g = globalThis
    g.__ui16Dialogs = 0
    dialog.showOpenDialog = async () => {
      g.__ui16Dialogs += 1
      return { canceled: true, filePaths: [] }
    }
  })
  const dialogs = (): Promise<number> => electronApp.evaluate(() => globalThis.__ui16Dialogs)
  await shotSettings(desktop, stub.wrapperPath)

  const web = await openWebClient(electronApp, desktop)
  await sizeWindows(electronApp)
  await shotSettings(web)
  notes.push(
    `web client: __ORCA_WEB_CLIENT__=${await web.evaluate(() => Boolean(Reflect.get(window, '__ORCA_WEB_CLIENT__')))}`
  )

  await goHome(web)
  await check(web, 'web: greeting + menu, location main', () => plusMenu(web, 'web-plus-menu'))
  await check(web, 'web: greeting + menu, location new workspace', async () => {
    await pickNewWorkspace(web)
    return plusMenu(web, 'web-plus-menu-new-workspace')
  })
  await check(web, 'web: greeting new workspace, chat', () =>
    greetingCreate(web, desktop, 'chat', 'hello sixteen', 'web-greeting-new-workspace-chat')
  )
  await check(web, 'web: + menu in the started chat', async () => {
    const plus = web.locator('[data-passero-plus-menu]').last()
    // The Pi stub asks to approve an edit; that card stands in for the composer until answered.
    const no = web.getByRole('button', { name: '否', exact: true }).last()
    await no.waitFor({ state: 'visible', timeout: 30_000 }).then(
      () => no.click(),
      () => undefined
    )
    await plus.waitFor({ state: 'visible', timeout: 60_000 })
    await plus.click()
    await expect(web.getByRole('menu').last()).toBeVisible({ timeout: 10_000 })
    await web.waitForTimeout(400)
    await shot(web, 'web-chat-plus-menu')
    return menuState(web)
  })
  await check(web, 'web: greeting new workspace, terminal', () =>
    greetingCreate(
      web,
      desktop,
      'terminal',
      'echo w >> /tmp/ui16-count-web.txt',
      'web-greeting-new-workspace-terminal'
    )
  )
  notes.push(`  web terminal command ran ${runs('/tmp/ui16-count-web.txt')} time(s)`)
  await check(web, 'web: greeting new workspace, + open terminal', async () => {
    await goHome(web)
    await pickNewWorkspace(web)
    const count = () =>
      web.evaluate(() => Object.values(window.__store!.getState().worktreesByRepo).flat().length)
    const before = await count()
    await newChatPage(web).locator('[data-passero-plus-menu]').first().click()
    await web.getByRole('menuitem', { name: /打开终端/ }).click()
    await expect.poll(count, { timeout: 90_000 }).toBeGreaterThan(before)
    await web.waitForTimeout(12_000)
    const id = await web.evaluate(() => window.__store!.getState().activeWorktreeId)
    const p = id
      ? await web.evaluate(
          (wid) => window.__store!.getState().getKnownWorktreeById(wid)?.path ?? null,
          id
        )
      : null
    return `path=${p?.split('/').pop()} web ${p ? await tabsAt(web, p) : '?'}; host ${p ? await tabsAt(desktop, p) : '?'}`
  })
  for (const mode of ['terminal', 'chat'] as const) {
    await check(
      web,
      `web: greeting new workspace, ${mode}, switch away while it is created`,
      async () => {
        await goHome(web)
        await pickNewWorkspace(web)
        const nc = newChatPage(web)
        if (mode === 'terminal') {
          await nc.getByRole('button', { name: /^聊天/ }).click()
          await web.getByRole('menuitem', { name: /^终端/ }).click()
          await web.waitForTimeout(400)
        }
        const known = await web.evaluate(() =>
          Object.values(window.__store!.getState().worktreesByRepo)
            .flat()
            .map((w) => w.path)
        )
        await nc.getByRole('textbox').first().click()
        await web.keyboard.type(
          mode === 'terminal' ? 'echo away >> /tmp/ui16-count-away.txt' : 'hello away'
        )
        await web.keyboard.press('Enter')
        await web.waitForTimeout(150)
        const mainRow = web.locator('[role="option"][data-worktree-id]').first()
        await mainRow.click({ force: true })
        const fresh = async (): Promise<string | null> =>
          web.evaluate(
            (before) =>
              Object.values(window.__store!.getState().worktreesByRepo)
                .flat()
                .map((w) => w.path)
                .find((p) => !before.includes(p)) ?? null,
            known
          )
        await expect.poll(fresh, { timeout: 90_000 }).not.toBeNull()
        await web.waitForTimeout(12_000)
        const p = (await fresh())!
        return `path=${p.split('/').pop()} active=${await web.evaluate(() => window.__store!.getState().activeWorktreeId?.split('/').pop())} web ${await tabsAt(web, p)}; host ${await tabsAt(desktop, p)}`
      }
    )
  }
  notes.push(`  switch-away terminal command ran ${runs('/tmp/ui16-count-away.txt')} time(s)`)
  if (BASE_RUN) {
    fs.writeFileSync(path.join(SHOT_DIR, 'notes.txt'), `${notes.join('\n')}\n`)
    return
  }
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
    await dialog.getByRole('textbox').first().fill('web-blank-16')
    await web.waitForTimeout(500)
    await shot(web, 'web-window-blank-terminal')
    notes.push(
      `  web window text: ${(await dialog.innerText()).replace(/\s+/g, ' ').slice(0, 200)}`
    )
    await web.keyboard.press('Escape')
    await web.waitForTimeout(300)
    if (await dialog.isVisible()) {
      await dialog.getByRole('textbox').first().click()
      await web.keyboard.press('ControlOrMeta+Enter')
    }
    await expect(dialog).toBeHidden({ timeout: 30_000 })
    await web.waitForTimeout(8000)
    const id = await web.evaluate(() => window.__store!.getState().activeWorktreeId)
    const p = id
      ? await web.evaluate(
          (wid) => window.__store!.getState().getKnownWorktreeById(wid)?.path ?? null,
          id
        )
      : null
    await web.evaluate(async () =>
      window.__store!.getState().updateSettings({ defaultTuiAgent: 'pi' })
    )
    return `path=${p?.split('/').pop()} web ${p ? await tabsAt(web, p) : '?'}; host ${p ? await tabsAt(desktop, p) : '?'}`
  })
  await goHome(desktop)
  await check(desktop, 'desktop local: greeting + menu', async () => {
    const state = await plusMenu(desktop, 'desktop-plus-menu')
    const before = await dialogs()
    await desktop.getByRole('menuitem', { name: /添加文件或图片/ }).click()
    await desktop.waitForTimeout(1500)
    return `${state}; dialogs ${before} -> ${await dialogs()}`
  })

  const offer = await createRuntimeDesktopPairingOffer(desktop)
  const client = await launchPairedElectronClient(offer, testInfo, 'Test host')
  await steadyApp(client.app)
  try {
    const cp = client.page
    await client.app.evaluate(({ BrowserWindow }) => {
      for (const win of BrowserWindow.getAllWindows()) {
        win.setContentSize(1440, 900)
      }
    })
    await shotSettings(cp)
    await cp.waitForTimeout(3000)
    notes.push(
      `paired desktop: repos=${await cp.evaluate(() =>
        window
          .__store!.getState()
          .repos.map((r) => r.displayName ?? r.path)
          .join(',')
      )}`
    )
    await goHome(cp)
    await check(cp, 'paired desktop: greeting + menu', () =>
      plusMenu(cp, 'paired-desktop-plus-menu')
    )
    await check(cp, 'paired desktop: greeting new workspace, terminal', () =>
      greetingCreate(
        cp,
        desktop,
        'terminal',
        'echo p >> /tmp/ui16-count-paired.txt',
        'paired-desktop-greeting-new-workspace-terminal'
      )
    )
    notes.push(
      `  paired desktop terminal command ran ${runs('/tmp/ui16-count-paired.txt')} time(s)`
    )
    await check(cp, 'paired desktop: greeting new workspace, chat', () =>
      greetingCreate(
        cp,
        desktop,
        'chat',
        'hello paired',
        'paired-desktop-greeting-new-workspace-chat'
      )
    )
  } finally {
    fs.writeFileSync(path.join(SHOT_DIR, 'notes.txt'), `${notes.join('\n')}\n`)
    await client.dispose().catch(() => undefined)
  }
})
