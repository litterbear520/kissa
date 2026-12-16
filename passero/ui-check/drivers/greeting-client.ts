// Greeting page helpers shared by drivers 17 and 21: window size, settings, shots, the web client's greeting and refusals.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { dismissSetupScriptPrompts } from '../../../tests/e2e/workspaces/sidebar/sidebar-setup-prompt'
import { capture } from './capture'

const STUB = path.join(process.cwd(), 'tests', 'e2e', 'fixtures', 'structured-pi-stub.cjs')
const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'ui-check-shots')

export async function sizeWindows(app: ElectronApplication, w = 1440, h = 900): Promise<void> {
  await app.evaluate(
    ({ BrowserWindow }, size) => {
      for (const win of BrowserWindow.getAllWindows()) {
        win.setContentSize(size.w, size.h)
      }
    },
    { w, h }
  )
}

export async function shot(page: Page, name: string): Promise<void> {
  await page.mouse.move(1300, 860)
  await page.waitForTimeout(800)
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  await capture(page, { path: path.join(SHOT_DIR, `passero-${name}.png`) })
}

// Shoots while the refusal's toast is up (toasts leave after a few seconds).
export async function shotWithToast(page: Page, name: string): Promise<void> {
  await page
    .locator('[data-sonner-toast]')
    .first()
    .waitFor({ state: 'visible', timeout: 15_000 })
    .catch(() => undefined)
  await page.waitForTimeout(800)
  await capture(page, { path: path.join(SHOT_DIR, `passero-${name}.png`) })
}

export async function settings(page: Page, extra: Record<string, unknown> = {}): Promise<void> {
  await page.evaluate(async (more) => {
    await window.__store!.getState().updateSettings({ uiLanguage: 'zh', theme: 'dark', ...more })
  }, extra)
  await page.waitForTimeout(1200)
  await dismissSetupScriptPrompts(page).catch(() => undefined)
  await page.evaluate(() => window.__store!.getState().setRightSidebarOpen(false))
  for (const name of ['No thanks', '不用了', '知道了', 'Got it']) {
    const b = page.getByRole('button', { name, exact: true })
    if (await b.isVisible().catch(() => false)) {
      await b.click()
    }
  }
  await page.keyboard.press('Escape')
}

export const greetingIn = (page: Page) => page.locator('.max-w-\\[720px\\]').last()

export async function greetingText(page: Page): Promise<string> {
  const g = greetingIn(page)
  const area = g.locator('textarea')
  if (await area.isVisible().catch(() => false)) {
    return `terminal:"${await area.inputValue()}"`
  }
  const edit = g.locator('[contenteditable="true"]').first()
  if (await edit.isVisible().catch(() => false)) {
    return `chat:"${(await edit.innerText()).trim()}"`
  }
  return 'no greeting'
}

// The red notice above the greeting's box, if any.
export async function boxNotice(page: Page): Promise<string> {
  const notice = greetingIn(page).getByText(/暂时无法发送|Can.t send right now/)
  return (await notice.count()) > 0
    ? `notice "${(await notice.first().innerText()).trim()}"`
    : 'no notice in the box'
}

export async function pickMode(page: Page, mode: RegExp): Promise<void> {
  await greetingIn(page)
    .getByRole('button')
    .filter({ hasText: /^(聊天|终端|Chat|Terminal|Pi|Claude|Codex)$/ })
    .first()
    .click()
  await page.getByRole('menuitem', { name: mode }).first().click()
  await page.waitForTimeout(300)
}

export async function typeInGreeting(page: Page, text: string): Promise<void> {
  const g = greetingIn(page)
  const area = g.locator('textarea')
  await (
    (await area.isVisible().catch(() => false))
      ? area
      : g.locator('[contenteditable="true"]').first()
  ).click()
  // Starts from an empty box: a refused send from an earlier step leaves its text there.
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Backspace')
  await page.keyboard.type(text)
  await page.waitForTimeout(400)
}

// Every toast shown since the last call (they leave after a few seconds, so a watcher keeps their text).
export async function toasts(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const w = window as unknown as { __uiCheckToasts?: string[]; __uiCheckToastWatch?: boolean }
    if (!w.__uiCheckToastWatch) {
      w.__uiCheckToastWatch = true
      w.__uiCheckToasts = []
      const seen = new WeakSet<Element>()
      new MutationObserver(() => {
        for (const n of document.querySelectorAll('[data-sonner-toast]')) {
          if (!seen.has(n)) {
            seen.add(n)
            setTimeout(
              () => w.__uiCheckToasts!.push((n.textContent ?? '').replace(/\s+/g, ' ').trim()),
              300
            )
          }
        }
      }).observe(document.body, { childList: true, subtree: true })
    }
    const out = w.__uiCheckToasts ?? []
    w.__uiCheckToasts = []
    return out
  })
}

// Records the web client's active workspace and the workspace's group shape on every store change.
export async function watchWeb(page: Page, worktreeId: string): Promise<void> {
  await page.evaluate((id) => {
    const w = window as unknown as { __uiCheckTrace?: string[] }
    w.__uiCheckTrace = []
    let last = ''
    window.__store!.subscribe((s) => {
      const groups = (s.groupsByWorktree[id] ?? [])
        .map((g) => `${g.id.slice(0, 4)}:${g.tabOrder.length}`)
        .join(',')
      const line = `active=${s.activeWorktreeId === id ? 'ws' : (s.activeWorktreeId ?? 'none')} groups=[${groups}] tabs=${(s.unifiedTabsByWorktree[id] ?? []).length}`
      if (line !== last) {
        last = line
        w.__uiCheckTrace!.push(line)
      }
    })
  }, worktreeId)
}
export const webTrace = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __uiCheckTrace?: string[] }).__uiCheckTrace?.splice(0).join(' | ') ??
      ''
  )

export const layoutOf = (page: Page, id: string) =>
  page.evaluate((wt) => JSON.stringify(window.__store!.getState().layoutByWorktree[wt]), id)

export async function goHome(page: Page): Promise<void> {
  await page.evaluate(() => window.__store!.getState().setActiveWorktree(null))
  await page.waitForTimeout(1500)
}

export async function pickNewWorkspace(page: Page): Promise<void> {
  const g = greetingIn(page)
  if (
    await g
      .getByRole('button', { name: /^(新工作区|New workspace)/ })
      .first()
      .isVisible()
      .catch(() => false)
  ) {
    return
  }
  await g.getByRole('button', { name: /^main/ }).first().click()
  await page.getByRole('menuitem', { name: /(新工作区|New workspace)/ }).click()
  await page.waitForTimeout(500)
}

export const hostTabs = (desktop: Page, worktreeId: string) =>
  desktop.evaluate((id) => {
    const s = window.__store!.getState()
    return (s.unifiedTabsByWorktree[id] ?? []).map((t) => t.contentType).join(',')
  }, worktreeId)

export const workspaceCount = (page: Page) =>
  page.evaluate(() => Object.values(window.__store!.getState().worktreesByRepo).flat().length)

// Makes the host refuse the web client's terminal and CLI starts: the client's create request names a workspace the host
// does not know, so the host answers with a refusal. The link is encrypted, so the request is changed before sealing.
export async function refuseTerminalStarts(web: Page, on: boolean): Promise<number> {
  return web.evaluate((enable) => {
    const w = window as unknown as {
      __uiCheckRefuse?: boolean
      __uiCheckRefused?: number
      __uiCheckPatched?: boolean
    }
    if (!w.__uiCheckPatched) {
      w.__uiCheckPatched = true
      w.__uiCheckRefused = 0
      const stringify = JSON.stringify
      const swap = (v: unknown): unknown => {
        if (w.__uiCheckRefuse && v && typeof v === 'object') {
          const o = v as { method?: string; params?: Record<string, unknown> }
          if (
            (o.method === 'session.tabs.createTerminal' ||
              o.method === 'terminal.createAgentSession' ||
              o.method === 'agentSession.create') &&
            o.params &&
            'worktree' in o.params
          ) {
            w.__uiCheckRefused = (w.__uiCheckRefused ?? 0) + 1
            return { ...o, params: { ...o.params, worktree: 'id:uiCheck-missing-workspace' } }
          }
        }
        return v
      }
      JSON.stringify = function (value: unknown, ...rest: unknown[]) {
        return (stringify as (...a: unknown[]) => string).call(JSON, swap(value), ...rest)
      } as typeof JSON.stringify
    }
    w.__uiCheckRefuse = enable
    return w.__uiCheckRefused ?? 0
  }, on)
}

export function createPiStubBin(prefix: string): {
  binDir: string
  wrapperPath: string
  log: string
} {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  const binDir = path.join(dir, 'bin')
  fs.mkdirSync(path.join(dir, 'sessions'), { recursive: true })
  fs.mkdirSync(binDir, { recursive: true })
  const wrapperPath = path.join(binDir, 'pi')
  const cmd = `"${process.execPath}" "${STUB}" "${path.join(dir, 'pi.jsonl')}" "${path.join(dir, 'sessions')}"`
  fs.writeFileSync(wrapperPath, `#!/bin/sh\nexec ${cmd} "$@"\n`)
  fs.chmodSync(wrapperPath, 0o755)
  return { binDir, wrapperPath, log: path.join(dir, 'pi.jsonl') }
}

export async function openWebClient(app: ElectronApplication, desktop: Page): Promise<Page> {
  const offer = await desktop.evaluate(async () =>
    window.api.mobile.getRuntimePairingUrl({ address: '127.0.0.1', rotate: true })
  )
  if (!offer.webClientUrl) {
    throw new Error('no web client URL')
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
    { url: offer.webClientUrl, partition: `ui-check-web-${Date.now()}` }
  )
  const page = await pagePromise
  await page.locator('[data-worktree-sidebar]').waitFor({ state: 'visible', timeout: 60_000 })
  return page
}
