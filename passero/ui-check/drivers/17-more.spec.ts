// UI check driver 17 (items 5 and 6): shoots the new workspace and refused new chat states into SHOT_DIR (run by ../shoot.sh).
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
import {
  createRuntimeDesktopPairingOffer,
  launchPairedElectronClient
} from '../../../tests/e2e/remote/paired-runtime/client-hosts/paired-electron-client'
import {
  boxNotice,
  createPiStubBin,
  goHome,
  greetingIn,
  greetingText,
  hostTabs,
  openWebClient,
  pickMode,
  pickNewWorkspace,
  refuseTerminalStarts,
  settings,
  shot,
  shotWithToast,
  sizeWindows,
  toasts,
  typeInGreeting
} from './greeting-client'

const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'shots17')
const notes: string[] = []
const say = (line: string): void => {
  console.log(`UI17 ${line}`)
  notes.push(line)
}
const flush = (name: string): void => {
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  fs.writeFileSync(path.join(SHOT_DIR, `notes-${name}.txt`), `${notes.join('\n')}\n`)
}

const stub = createPiStubBin('ui17b-pi-')
test.use({
  launchEnv: { PATH: [stub.binDir, process.env.PATH ?? ''].join(path.delimiter) },
  orcaAppExtraArgs: ['--force-color-profile=srgb', '--force-device-scale-factor=1'],
  screenshot: 'off',
  trace: 'off'
})

// Records every terminal or CLI create request the web client sends, with its command.
async function recordCreates(web: Page): Promise<void> {
  await web.evaluate(() => {
    const w = window as unknown as { __ui17Creates?: string[]; __ui17Rec?: boolean }
    w.__ui17Creates = []
    if (w.__ui17Rec) {
      return
    }
    w.__ui17Rec = true
    const stringify = JSON.stringify
    JSON.stringify = function (value: unknown, ...rest: unknown[]) {
      const o = value as {
        method?: string
        params?: { command?: string; startupCommand?: string }
      } | null
      if (
        o &&
        typeof o === 'object' &&
        typeof o.method === 'string' &&
        /createTerminal|createAgentSession|ensureAgentSession|terminal\.(create|write|send)/.test(
          o.method
        )
      ) {
        w.__ui17Creates!.push(`${o.method}${o.params?.command ? `(${o.params.command})` : ''}`)
      }
      return (stringify as (...a: unknown[]) => string).call(JSON, value, ...rest)
    } as typeof JSON.stringify
  })
}
const creates = (web: Page) =>
  web.evaluate(
    () =>
      (window as unknown as { __ui17Creates?: string[] }).__ui17Creates?.splice(0).join(' ') ?? ''
  )

// 5. The web greeting with New workspace in terminal mode, many times: how often each command runs, and where it ends.
test('item5 new workspace terminal command runs once', async ({
  orcaPage: desktop,
  electronApp
}) => {
  const RUNS = Number(process.env.ITEM5_RUNS ?? 1)
  test.setTimeout(120_000 + RUNS * 2 * 60_000)
  await sizeWindows(electronApp)
  await dismissSetupScriptPrompts(desktop)
  await waitForActiveWorktree(desktop)
  await ensureTerminalVisible(desktop)
  await settings(desktop)
  const web = await openWebClient(electronApp, desktop)
  await sizeWindows(electronApp)
  await settings(web)
  await recordCreates(web)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui17-item5-'))
  const ran = (f: string): number =>
    fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).length : 0
  const paths = () =>
    web.evaluate(() =>
      Object.values(window.__store!.getState().worktreesByRepo)
        .flat()
        .map((w) => w.path)
    )
  const name = (p: string | null | undefined) => p?.split('/').pop() ?? 'none'
  for (const away of process.env.ITEM5_AWAY === '0' ? [false] : [false, true]) {
    for (let i = 1; i <= RUNS; i++) {
      const label = `item5 ${away ? 'switch away' : 'stay'} #${i}`
      try {
        await goHome(web)
        await pickNewWorkspace(web)
        await pickMode(web, /^(终端|Terminal)$/)
        const file = path.join(dir, `${away ? 'away' : 'stay'}-${i}.txt`)
        await typeInGreeting(web, `echo ${i} pid=$$ r=$RANDOM >> ${file}`)
        const known = await paths()
        await creates(web)
        await web.keyboard.press('Enter')
        let mainId: string | null = null
        let switchedTo = ''
        if (away) {
          await web.waitForTimeout(150)
          const row = web.locator('[role="option"][data-worktree-id]').first()
          mainId = await row.getAttribute('data-worktree-id')
          await row.click({ force: true })
          await web.waitForTimeout(1000)
          switchedTo = await web.evaluate(() => {
            const s = window.__store!.getState()
            return `${s.activeView}/${s.activeWorktreeId?.split('/').pop() ?? 'none'}/${s.activePendingCreationId ? 'creation view' : 'no creation view'}`
          })
        }
        const fresh = async (): Promise<string | null> =>
          (await paths()).find((p) => !known.includes(p)) ?? null
        await expect.poll(fresh, { timeout: 90_000 }).not.toBeNull()
        await web.waitForTimeout(10_000)
        const created = (await fresh())!
        const active = await web.evaluate(() => {
          const s = window.__store!.getState()
          return s.activeWorktreeId
            ? (s.getKnownWorktreeById(s.activeWorktreeId)?.path ?? s.activeWorktreeId)
            : null
        })
        const where =
          active === created
            ? 'the new workspace'
            : `${name(active)}${mainId ? ' (switched to)' : ''}`
        say(
          `${label}: ${switchedTo ? `1s after the click: ${switchedTo}; ` : ''}ran ${ran(file)} time(s)${ran(file) > 1 ? ` [${fs.readFileSync(file, 'utf8').trim().split('\n').join(' / ')}]` : ''}; ends on ${where}; requests ${await creates(web)}; host ${await hostTabsAt(desktop, created)}`
        )
        if (i === 1 && !away) {
          await shot(web, 'item5-new-workspace-terminal')
        }
      } catch (error) {
        say(`${label}: ERROR ${String(error).split('\n').slice(0, 2).join(' / ')}`)
      }
    }
  }
  flush('item5')
})

const hostTabsAt = (desktop: Page, worktreePath: string) =>
  desktop.evaluate((p) => {
    const s = window.__store!.getState()
    const w = Object.values(s.worktreesByRepo)
      .flat()
      .find((x) => x.path === p)
    return w
      ? `[${(s.unifiedTabsByWorktree[w.id] ?? []).map((t) => t.contentType).join(',')}]`
      : 'unknown'
  }, worktreePath)

// 5b. Desktop greeting, New workspace, chat mode: send and switch away at once; does upstream's "is ready" toast show.
test('item5b switch away shows no ready toast', async ({ orcaPage: page, electronApp }) => {
  const RUNS = Number(process.env.ITEM5B_RUNS ?? 1)
  test.setTimeout(120_000 + RUNS * 90_000)
  await sizeWindows(electronApp)
  await dismissSetupScriptPrompts(page)
  await waitForActiveWorktree(page)
  await ensureTerminalVisible(page)
  await settings(page, {
    nativeChatProviders: { claude: true, codex: true, pi: true },
    defaultTuiAgent: 'pi',
    agentCmdOverrides: { pi: `"${stub.wrapperPath}"` }
  })
  await toasts(page)
  const paths = () =>
    page.evaluate(() =>
      Object.values(window.__store!.getState().worktreesByRepo)
        .flat()
        .map((w) => w.path)
    )
  for (let i = 1; i <= RUNS; i++) {
    const label = `item5b chat, switch away #${i}`
    try {
      await goHome(page)
      await pickNewWorkspace(page)
      await typeInGreeting(page, `hello away ${i}`)
      const known = await paths()
      await toasts(page)
      await page.keyboard.press('Enter')
      await page.waitForTimeout(150)
      const row = page.locator('[role="option"][data-worktree-id]').first()
      await row.click({ force: true })
      await expect
        .poll(async () => (await paths()).some((p) => !known.includes(p)), { timeout: 90_000 })
        .toBe(true)
      await page.waitForTimeout(8000)
      const ready = (await toasts(page)).filter((t) => /已就绪|is ready/.test(t))
      const visible = await page
        .locator('[data-sonner-toast]')
        .filter({ hasText: /已就绪|is ready/ })
        .count()
      say(`${label}: ready toasts seen ${JSON.stringify(ready)}; still on screen ${visible}`)
      if (visible > 0 && i === 1) {
        await shot(page, 'item5b-ready-toast')
      }
      if (i === 1 && visible === 0) {
        await shot(page, 'item5b-switch-away-no-toast')
      }
      for (const close of await page.locator('[data-sonner-toast] button').all()) {
        await close.click({ force: true }).catch(() => undefined)
      }
    } catch (error) {
      say(`${label}: ERROR ${String(error).split('\n').slice(0, 2).join(' / ')}`)
    }
  }
  flush('item5b')
})

// 6. The home New chat page with an existing workspace on a paired host: each mode refused, then accepted a few times.
test('item6 home new chat refused', async ({ orcaPage: desktop, electronApp }) => {
  const RUNS = Number(process.env.ITEM6_RUNS ?? 1)
  test.setTimeout(240_000 + RUNS * 3 * 40_000)
  await sizeWindows(electronApp)
  await dismissSetupScriptPrompts(desktop)
  const wt = await waitForActiveWorktree(desktop)
  await ensureTerminalVisible(desktop)
  await settings(desktop, {
    nativeChatProviders: { claude: true, codex: true, pi: true },
    defaultTuiAgent: 'pi',
    agentCmdOverrides: { pi: `"${stub.wrapperPath}"` }
  })
  const web = await openWebClient(electronApp, desktop)
  await sizeWindows(electronApp)
  await settings(web)
  await toasts(web)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui17-item6-'))
  const ran = (f: string): number =>
    fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).length : 0
  const active = () =>
    web.evaluate(
      () => window.__store!.getState().activeWorktreeId?.split('/').pop() ?? 'none (New chat page)'
    )
  const modes = [
    ['chat', /^(聊天|Chat)$/],
    ['Pi CLI', /^Pi$/],
    ['terminal', /^(终端|Terminal)$/]
  ] as const
  const send = async (mode: RegExp, text: string): Promise<void> => {
    await goHome(web)
    await expect(greetingIn(web).getByRole('textbox').first()).toBeVisible({ timeout: 20_000 })
    await pickMode(web, mode)
    await typeInGreeting(web, text)
    await web.keyboard.press('Enter')
  }
  await refuseTerminalStarts(web, true)
  for (const [name, mode] of modes) {
    const label = `item6 refused, ${name}`
    try {
      const before = await hostTabs(desktop, wt)
      await send(mode, name === 'terminal' ? 'echo home refused' : `hello home ${name}`)
      await shotWithToast(web, `item6-refused-${name.replace(/\W+/g, '-').toLowerCase()}`)
      await web.waitForTimeout(8000)
      say(
        `${label}: on ${await active()}; greeting ${await greetingText(web)}; ${await boxNotice(web)}; toasts ${JSON.stringify(await toasts(web))}; host tabs [${before}] -> [${await hostTabs(desktop, wt)}]`
      )
    } catch (error) {
      say(`${label}: ERROR ${String(error).split('\n').slice(0, 2).join(' / ')}`)
    }
  }
  say(`refused requests: ${await refuseTerminalStarts(web, false)}`)
  try {
    const before = (await hostTabs(desktop, wt)).split(',').filter(Boolean).length
    await goHome(web)
    await expect(greetingIn(web).getByRole('textbox').first()).toBeVisible({ timeout: 20_000 })
    await pickMode(web, /^(聊天|Chat)$/)
    await greetingIn(web).locator('[contenteditable="true"]').first().click()
    await web.keyboard.press('ControlOrMeta+a')
    await web.keyboard.press('Backspace')
    await web.keyboard.press('Enter')
    await web.waitForTimeout(12_000)
    say(
      `item6 accepted, chat with no first message: on ${await active()}; host tabs ${before} -> ${(await hostTabs(desktop, wt)).split(',').filter(Boolean).length}; client tabs ${await web.evaluate((id) => (window.__store!.getState().unifiedTabsByWorktree[id] ?? []).map((t) => t.contentType).join(','), wt)}; toasts ${JSON.stringify(await toasts(web))}`
    )
  } catch (error) {
    say(
      `item6 accepted, chat with no first message: ERROR ${String(error).split('\n').slice(0, 2).join(' / ')}`
    )
  }
  for (const [name, mode] of modes) {
    for (let i = 1; i <= RUNS; i++) {
      const label = `item6 accepted, ${name} #${i}`
      try {
        const file = path.join(dir, `${name.replace(/\W+/g, '-')}-${i}.txt`)
        const before = (await hostTabs(desktop, wt)).split(',').filter(Boolean).length
        const idsBefore = await web.evaluate(
          (id) => (window.__store!.getState().unifiedTabsByWorktree[id] ?? []).map((t) => t.id),
          wt
        )
        await send(
          mode,
          name === 'terminal' ? `echo ${i} >> ${file}` : `hello accepted ${name} ${i}`
        )
        await web.waitForTimeout(12_000)
        const after = (await hostTabs(desktop, wt)).split(',').filter(Boolean).length
        const shown = await web.evaluate(
          ({ id, before }) => {
            const s = window.__store!.getState()
            const tabs = s.unifiedTabsByWorktree[id] ?? []
            const group = (s.groupsByWorktree[id] ?? []).find(
              (g) => g.id === s.activeGroupIdByWorktree[id]
            )
            const tab = tabs.find((t) => t.id === group?.activeTabId)
            const fresh = tabs.filter((t) => !before.includes(t.id)).map((t) => t.contentType)
            return tab
              ? `${tab.contentType}${before.includes(tab.id) ? ' (an older one)' : ' (the new one)'}; new tabs [${fresh.join(',')}]`
              : 'none'
          },
          { id: wt, before: idsBefore }
        )
        say(
          `${label}: on ${await active()}; showing ${shown}; host tabs ${before} -> ${after}${name === 'terminal' ? `; command ran ${ran(file)} time(s)` : ''}; toasts ${JSON.stringify(await toasts(web))}`
        )
        const no = web.getByRole('button', { name: /^(否|No)$/ }).last()
        if (await no.isVisible().catch(() => false)) {
          await no.click()
        }
      } catch (error) {
        say(`${label}: ERROR ${String(error).split('\n').slice(0, 2).join(' / ')}`)
      }
    }
  }
  flush('item6')
})

// 6 on a desktop client paired to the host: the New chat page, terminal and Pi CLI, refused then accepted.
test('item6 paired desktop client', async ({ orcaPage: desktop, electronApp }, testInfo) => {
  const RUNS = Number(process.env.ITEM6_RUNS ?? 1)
  test.setTimeout(300_000 + RUNS * 2 * 40_000)
  await sizeWindows(electronApp)
  await dismissSetupScriptPrompts(desktop)
  await waitForActiveWorktree(desktop)
  await ensureTerminalVisible(desktop)
  await settings(desktop, {
    nativeChatProviders: { claude: true, codex: true, pi: true },
    defaultTuiAgent: 'pi',
    agentCmdOverrides: { pi: `"${stub.wrapperPath}"` }
  })
  const offer = await createRuntimeDesktopPairingOffer(desktop)
  const client = await launchPairedElectronClient(offer, testInfo, 'Test host')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui17-item6d-'))
  const ran = (f: string): number =>
    fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).length : 0
  try {
    const cp = client.page
    await client.app.evaluate(({ BrowserWindow }) => {
      for (const win of BrowserWindow.getAllWindows()) {
        win.setContentSize(1440, 900)
      }
    })
    await settings(cp)
    await cp.waitForTimeout(3000)
    await toasts(cp)
    // The client's own requests may be sealed in its renderer or its main process; refuse in both.
    const refuse = async (on: boolean): Promise<string> => {
      const inRenderer = await refuseTerminalStarts(cp, on)
      const inMain = await client.app.evaluate((_electron, enable) => {
        const g = globalThis as unknown as {
          __ui17Refuse?: boolean
          __ui17Refused?: number
          __ui17Patched?: boolean
        }
        if (!g.__ui17Patched) {
          g.__ui17Patched = true
          g.__ui17Refused = 0
          const stringify = JSON.stringify
          JSON.stringify = function (value: unknown, ...rest: unknown[]) {
            let v = value
            if (g.__ui17Refuse && v && typeof v === 'object') {
              const o = v as { method?: string; params?: Record<string, unknown> }
              if (
                (o.method === 'session.tabs.createTerminal' ||
                  o.method === 'terminal.createAgentSession' ||
                  o.method === 'agentSession.create') &&
                o.params &&
                'worktree' in o.params
              ) {
                g.__ui17Refused = (g.__ui17Refused ?? 0) + 1
                v = { ...o, params: { ...o.params, worktree: 'id:ui17-missing-workspace' } }
              }
            }
            return (stringify as (...a: unknown[]) => string).call(JSON, v, ...rest)
          } as typeof JSON.stringify
        }
        g.__ui17Refuse = enable
        return g.__ui17Refused ?? 0
      }, on)
      return `renderer ${inRenderer}, main ${inMain}`
    }
    const clientActive = () =>
      cp.evaluate(() => window.__store!.getState().activeWorktreeId ?? 'none (New chat page)')
    const send = async (mode: RegExp, text: string): Promise<void> => {
      await goHome(cp)
      await expect(greetingIn(cp).getByRole('textbox').first()).toBeVisible({ timeout: 20_000 })
      await pickMode(cp, mode)
      await typeInGreeting(cp, text)
      await cp.keyboard.press('Enter')
    }
    const modes = [
      ['Pi CLI', /^Pi$/],
      ['terminal', /^(终端|Terminal)$/]
    ] as const
    say(
      `paired desktop: chips ${(await greetingIn(cp).locator('button').allInnerTexts()).join(' | ')}`
    )
    await refuse(true)
    for (const [name, mode] of modes) {
      const label = `item6 paired desktop refused, ${name}`
      try {
        await send(mode, name === 'terminal' ? 'echo paired refused' : 'hello paired refused')
        await shotWithToast(
          cp,
          `item6-paired-desktop-refused-${name.replace(/\W+/g, '-').toLowerCase()}`
        )
        await cp.waitForTimeout(8000)
        say(
          `${label}: on ${await clientActive()}; greeting ${await greetingText(cp)}; ${await boxNotice(cp)}; toasts ${JSON.stringify(await toasts(cp))}`
        )
      } catch (error) {
        say(`${label}: ERROR ${String(error).split('\n').slice(0, 2).join(' / ')}`)
      }
    }
    say(`paired desktop refused requests: ${await refuse(false)}`)
    for (const [name, mode] of modes) {
      for (let i = 1; i <= RUNS; i++) {
        const label = `item6 paired desktop accepted, ${name} #${i}`
        try {
          const file = path.join(dir, `${name.replace(/\W+/g, '-')}-${i}.txt`)
          const target = await cp.evaluate(() => {
            const s = window.__store!.getState()
            return (
              Object.values(s.worktreesByRepo)
                .flat()
                .find((w) => w.isMainWorktree)?.id ?? null
            )
          })
          const idsBefore = await cp.evaluate(
            (id) =>
              id
                ? (window.__store!.getState().unifiedTabsByWorktree[id] ?? []).map((t) => t.id)
                : [],
            target
          )
          await send(
            mode,
            name === 'terminal' ? `echo ${i} >> ${file}` : `hello paired accepted ${i}`
          )
          await cp.waitForTimeout(12_000)
          const shown = await cp.evaluate(
            ({ id, before }) => {
              if (!id) {
                return 'no target'
              }
              const s = window.__store!.getState()
              const tabs = s.unifiedTabsByWorktree[id] ?? []
              const group = (s.groupsByWorktree[id] ?? []).find(
                (g) => g.id === s.activeGroupIdByWorktree[id]
              )
              const tab = tabs.find((t) => t.id === group?.activeTabId)
              const fresh = tabs.filter((t) => !before.includes(t.id)).map((t) => t.contentType)
              return `${s.activeWorktreeId === id ? 'in the workspace' : `on ${s.activeWorktreeId ?? 'New chat page'}`}; showing ${tab ? `${tab.contentType}${before.includes(tab.id) ? ' (an older one)' : ' (the new one)'}` : 'none'}; new tabs [${fresh.join(',')}]`
            },
            { id: target, before: idsBefore }
          )
          say(
            `${label}: ${shown}${name === 'terminal' ? `; command ran ${ran(file)} time(s)` : ''}; toasts ${JSON.stringify(await toasts(cp))}`
          )
          if (i === 1) {
            await shot(
              cp,
              `item6-paired-desktop-accepted-${name.replace(/\W+/g, '-').toLowerCase()}`
            )
          }
        } catch (error) {
          say(`${label}: ERROR ${String(error).split('\n').slice(0, 2).join(' / ')}`)
        }
      }
    }
  } finally {
    flush('item6-paired-desktop')
    await client.dispose().catch(() => undefined)
  }
})
