// UI check driver 21: shoots the new chat keeps input across targets states into SHOT_DIR (run by ../shoot.sh).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from '../../../tests/e2e/desktop/electron-fixtures/orca-app'
import {
  ensureTerminalVisible,
  waitForActiveWorktree
} from '../../../tests/e2e/desktop/renderer-probes/store'
import { dismissSetupScriptPrompts } from '../../../tests/e2e/workspaces/sidebar/sidebar-setup-prompt'
import { capture } from './capture'
import {
  createPiStubBin,
  goHome,
  greetingIn,
  greetingText,
  openWebClient,
  pickMode,
  pickNewWorkspace,
  settings,
  shot,
  sizeWindows,
  toasts,
  typeInGreeting,
  workspaceCount
} from './greeting-client'

const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'shots21')
const notes: string[] = []
const say = (line: string): void => {
  console.log(`UI21 ${line}`)
  notes.push(line)
}
const flush = (name: string): void => {
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  fs.writeFileSync(path.join(SHOT_DIR, `notes-${name}.txt`), `${notes.join('\n')}\n`)
}

const stub = createPiStubBin('ui21-pi-')
test.use({
  launchEnv: { PATH: [stub.binDir, process.env.PATH ?? ''].join(path.delimiter) },
  orcaAppExtraArgs: ['--force-color-profile=srgb', '--force-device-scale-factor=1'],
  screenshot: 'off',
  trace: 'off'
})

const SECOND = 'ui21-second'
const chipRow = (page: Page) => greetingIn(page).locator('div.mt-2\\.5').first()

async function moveTo(page: Page, target: RegExp): Promise<void> {
  await chipRow(page).getByRole('button').nth(1).click()
  await page.getByRole('menuitem', { name: target }).first().click()
  await page.waitForTimeout(1200)
}

async function addSecondWorkspace(desktop: Page): Promise<void> {
  await desktop.evaluate(async (name) => {
    const s = window.__store!.getState()
    const main = s.getKnownWorktreeById(s.activeWorktreeId ?? '')!
    await s.createWorktree(main.repoId, name, undefined, 'skip')
    await s.fetchWorktrees(main.repoId)
    s.setActiveWorktree(main.id)
  }, SECOND)
  await desktop.waitForTimeout(1500)
}

async function prepare(desktop: Page): Promise<void> {
  await dismissSetupScriptPrompts(desktop)
  await waitForActiveWorktree(desktop)
  await ensureTerminalVisible(desktop)
  await settings(desktop, {
    nativeChatProviders: { claude: true, codex: true, pi: true },
    defaultTuiAgent: 'pi',
    agentCmdOverrides: { pi: `"${stub.wrapperPath}"` }
  })
}

const MODES = [
  ['terminal', /^(终端|Terminal)$/],
  ['chat', /^(聊天|Chat)$/],
  ['Pi CLI', /^Pi$/]
] as const

// 1. The New chat page: type in each mode, move to the second workspace, to a new workspace, and back to main.
async function switchTargets(page: Page, client: string): Promise<void> {
  for (const [name, mode] of MODES) {
    const label = `item1 ${client} ${name}`
    try {
      await goHome(page)
      await expect(greetingIn(page).getByRole('textbox').first()).toBeVisible({ timeout: 20_000 })
      await moveTo(page, /^main/)
      await pickMode(page, mode)
      const text = name === 'terminal' ? 'echo kept across targets' : `kept ${name} message`
      await typeInGreeting(page, text)
      const tag = name.replace(/\W+/g, '-').toLowerCase()
      await shot(page, `item1-${client}-${tag}-before-switch`)
      const typed = await greetingText(page)
      await moveTo(page, new RegExp(`^${SECOND}`))
      const second = await greetingText(page)
      await shot(page, `item1-${client}-${tag}-after-switch`)
      await moveTo(page, /(新工作区|New workspace)/)
      const fresh = await greetingText(page)
      await moveTo(page, /^main/)
      const back = await greetingText(page)
      say(
        `${label}: typed ${typed}; on ${SECOND} ${second}; on new workspace ${fresh}; back on main ${back}`
      )
      await typeInGreeting(page, '')
    } catch (error) {
      say(`${label}: ERROR ${String(error).split('\n').slice(0, 3).join(' / ')}`)
      await shot(page, `err-${label.replace(/\W+/g, '-')}`).catch(() => undefined)
    }
    await page.keyboard.press('Escape').catch(() => undefined)
  }
  try {
    await goHome(page)
    await pickMode(page, /^(终端|Terminal)$/)
    await typeInGreeting(page, 'echo left behind')
    const main = await page.evaluate(() => {
      const s = window.__store!.getState()
      return (
        Object.values(s.worktreesByRepo)
          .flat()
          .find((w) => w.isMainWorktree)?.id ?? null
      )
    })
    await page.evaluate((id) => window.__store!.getState().setActiveWorktree(id), main)
    await page.waitForTimeout(1500)
    await goHome(page)
    say(`item1 ${client} leave and come back: ${await greetingText(page)}`)
  } catch (error) {
    say(
      `item1 ${client} leave and come back: ERROR ${String(error).split('\n').slice(0, 2).join(' / ')}`
    )
  }
}

test('item1 desktop new chat keeps input', async ({ orcaPage: desktop, electronApp }) => {
  test.setTimeout(300_000)
  await sizeWindows(electronApp)
  await prepare(desktop)
  await addSecondWorkspace(desktop)
  await switchTargets(desktop, 'desktop')
  flush('item1-desktop')
})

test('item1 web new chat keeps input', async ({ orcaPage: desktop, electronApp }) => {
  test.setTimeout(300_000)
  await sizeWindows(electronApp)
  await prepare(desktop)
  await addSecondWorkspace(desktop)
  const web = await openWebClient(electronApp, desktop)
  await sizeWindows(electronApp)
  await settings(web)
  await web.waitForTimeout(2000)
  await switchTargets(web, 'web')
  flush('item1-web')
})

// Makes the host refuse the web client's workspace creates: the request names a project the host does not know.
async function failCreates(web: Page, on: boolean): Promise<number> {
  return web.evaluate((enable) => {
    const w = window as unknown as {
      __ui21Fail?: boolean
      __ui21Failed?: number
      __ui21FailPatched?: boolean
    }
    if (!w.__ui21FailPatched) {
      w.__ui21FailPatched = true
      w.__ui21Failed = 0
      const stringify = JSON.stringify
      JSON.stringify = function (value: unknown, ...rest: unknown[]) {
        let v = value
        if (w.__ui21Fail && v && typeof v === 'object') {
          const o = v as { method?: string; params?: Record<string, unknown> }
          if (o.method === 'worktree.create' && o.params && 'repo' in o.params) {
            w.__ui21Failed = (w.__ui21Failed ?? 0) + 1
            v = { ...o, params: { ...o.params, repo: 'ui21-missing-project' } }
          }
        }
        return (stringify as (...a: unknown[]) => string).call(JSON, v, ...rest)
      } as typeof JSON.stringify
    }
    w.__ui21Fail = enable
    return w.__ui21Failed ?? 0
  }, on)
}

const pendingStatuses = (page: Page) =>
  page.evaluate(() =>
    JSON.stringify(
      Object.values(window.__store!.getState().pendingWorktreeCreations).map((p) => p.status)
    )
  )

// 2. The New chat page sends to a new workspace, the first create fails, Retry on the creation page succeeds.
test('item2 retry after a failed create', async ({ orcaPage: desktop, electronApp }) => {
  test.setTimeout(400_000)
  await sizeWindows(electronApp)
  await prepare(desktop)
  const web = await openWebClient(electronApp, desktop)
  await sizeWindows(electronApp)
  await settings(web)
  await toasts(web)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui21-item2-'))
  const ran = (f: string): number =>
    fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).length : 0
  const piGot = (text: string): number =>
    fs.existsSync(stub.log) ? fs.readFileSync(stub.log, 'utf8').split(text).length - 1 : 0
  for (const [name, mode] of [MODES[0], MODES[2]] as const) {
    const label = `item2 ${name}`
    try {
      const file = path.join(dir, `${name.replace(/\W+/g, '-')}.txt`)
      const text = name === 'terminal' ? `echo retried >> ${file}` : 'hello retried twenty-one'
      await goHome(web)
      await expect(greetingIn(web).getByRole('textbox').first()).toBeVisible({ timeout: 20_000 })
      await pickNewWorkspace(web)
      await pickMode(web, mode)
      await typeInGreeting(web, text)
      const before = await workspaceCount(web)
      await failCreates(web, true)
      await web.keyboard.press('Enter')
      await expect.poll(() => pendingStatuses(web), { timeout: 60_000 }).toContain('error')
      await shot(web, `item2-${name.replace(/\W+/g, '-').toLowerCase()}-first-failed`)
      await failCreates(web, false)
      await web
        .getByRole('button', { name: /^(重试|Retry)$/ })
        .first()
        .click()
      await web.waitForTimeout(25_000)
      await shot(web, `item2-${name.replace(/\W+/g, '-').toLowerCase()}-retry-succeeded`)
      const where = await web.evaluate(() => {
        const s = window.__store!.getState()
        const id = s.activeWorktreeId
        const tabs = id
          ? (s.unifiedTabsByWorktree[id] ?? []).map((t) => t.contentType).join(',')
          : ''
        return `on ${id?.split('/').pop() ?? 'New chat page'} tabs [${tabs}]`
      })
      const got =
        name === 'terminal'
          ? `command ran ${ran(file)} time(s)`
          : `Pi got the message ${piGot('hello retried twenty-one')} time(s)`
      say(
        `${label}: workspaces ${before} -> ${await workspaceCount(web)}; pending ${await pendingStatuses(web)}; ${where}; ${got}; toasts ${JSON.stringify(await toasts(web))}`
      )
    } catch (error) {
      say(`${label}: ERROR ${String(error).split('\n').slice(0, 3).join(' / ')}`)
      await shot(web, `err-${label.replace(/\W+/g, '-')}`).catch(() => undefined)
    }
  }
  say(`creates refused: ${await failCreates(web, false)}`)
  flush('item2')
})

// Holds every message the web client sends for `ms` while on, so a launch stays waiting on the host.
async function holdSends(web: Page, ms: number): Promise<void> {
  await web.evaluate((delay) => {
    const w = window as unknown as { __ui21Hold?: number; __ui21HoldPatched?: boolean }
    if (!w.__ui21HoldPatched) {
      w.__ui21HoldPatched = true
      const send = WebSocket.prototype.send
      WebSocket.prototype.send = function (this: WebSocket, data) {
        if (w.__ui21Hold) {
          setTimeout(() => send.call(this, data), w.__ui21Hold)
        } else {
          send.call(this, data)
        }
      }
    }
    w.__ui21Hold = delay
  }, ms)
}

// 3. The workspace greeting while a terminal start waits on the host: the + menu's three workspace items.
test('item3 plus menu while starting', async ({ orcaPage: desktop, electronApp }) => {
  test.setTimeout(200_000)
  await sizeWindows(electronApp)
  await prepare(desktop)
  const wt = await waitForActiveWorktree(desktop)
  const web = await openWebClient(electronApp, desktop)
  await sizeWindows(electronApp)
  await settings(web)
  try {
    await desktop.evaluate((id) => {
      const s = window.__store!.getState()
      for (const tab of s.unifiedTabsByWorktree[id] ?? []) {
        s.closeUnifiedTab(tab.id)
      }
    }, wt)
    await web.evaluate((id) => window.__store!.getState().setActiveWorktree(id), wt)
    await expect(greetingIn(web).getByRole('textbox').first()).toBeVisible({ timeout: 30_000 })
    await pickMode(web, /^(终端|Terminal)$/)
    await typeInGreeting(web, 'echo waiting')
    await holdSends(web, 8000)
    await web.keyboard.press('Enter')
    await web.waitForTimeout(500)
    await greetingIn(web).locator('[data-passero-plus-menu]').first().click()
    await web.waitForTimeout(400)
    const states = await web
      .getByRole('menuitem')
      .evaluateAll((items) =>
        items.map(
          (i) =>
            `${(i.textContent ?? '').trim()}=${i.getAttribute('data-disabled') !== null ? 'grey' : 'live'}`
        )
      )
    await capture(web, { path: path.join(SHOT_DIR, 'passero-item3-plus-while-starting.png') })
    const changes = web.getByRole('menuitem', { name: /(查看改动|查看更改|View changes)/ })
    await changes.click({ timeout: 2000 }).catch(() => undefined)
    await web.waitForTimeout(500)
    const sidebar = await web.evaluate(() => {
      const s = window.__store!.getState()
      return `${s.rightSidebarOpen ? 'open' : 'closed'}:${s.rightSidebarTab}`
    })
    await holdSends(web, 0)
    await web.keyboard.press('Escape')
    await web.waitForTimeout(12_000)
    say(
      `item3 while starting: menu ${JSON.stringify(states)}; right sidebar after clicking View changes ${sidebar}; after the start ${await greetingText(web)}`
    )
  } catch (error) {
    say(`item3: ERROR ${String(error).split('\n').slice(0, 3).join(' / ')}`)
  }
  flush('item3')
})
