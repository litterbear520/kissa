// UI check driver 17: shoots the greeting input, + menu and refusals states into SHOT_DIR (run by ../shoot.sh).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect } from '@stablyai/playwright-test'
import { steadyApp, test } from './fixture'
import { createRestartSession } from '../../../tests/e2e/desktop/electron-fixtures/orca-restart'
import {
  ensureTerminalVisible,
  waitForActiveWorktree,
  waitForSessionReady
} from '../../../tests/e2e/desktop/renderer-probes/store'
import { dismissSetupScriptPrompts } from '../../../tests/e2e/workspaces/sidebar/sidebar-setup-prompt'
import { createSeededTestRepo } from '../../../tests/e2e/workspaces/repository-fixtures/seeded-test-repo'
import { cleanupTestRepository } from '../../../tests/e2e/global-teardown'
import { findPageByWindowKey } from '../../../tests/e2e/golden-journeys/multi-window/multi-window-golden-assertions'
import {
  attachGitRepo,
  claimNewWindow
} from '../../../tests/e2e/golden-journeys/multi-window/multi-window-golden-steps'
import {
  boxNotice,
  createPiStubBin,
  goHome,
  greetingIn,
  greetingText,
  hostTabs,
  layoutOf,
  openWebClient,
  pickMode,
  pickNewWorkspace,
  refuseTerminalStarts,
  settings,
  shot,
  shotWithToast,
  sizeWindows,
  toasts,
  typeInGreeting,
  watchWeb,
  webTrace,
  workspaceCount,
  workspaceRows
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

const stub = createPiStubBin('ui17-pi-')
test.use({
  launchEnv: { PATH: [stub.binDir, process.env.PATH ?? ''].join(path.delimiter) },
  orcaAppExtraArgs: ['--force-color-profile=srgb', '--force-device-scale-factor=1'],
  screenshot: 'off',
  trace: 'off'
})

// 1. A side-by-side main area: a chat with an unsent message on the left, the split landing with a typed query on the
// right; each step that rebuilds the layout.
test('item1 layout rebuilds keep the greeting', async ({ orcaPage: page, electronApp }) => {
  test.setTimeout(300_000)
  await sizeWindows(electronApp)
  await dismissSetupScriptPrompts(page)
  const wt = await waitForActiveWorktree(page)
  await ensureTerminalVisible(page)
  await settings(page, {
    nativeChatProviders: { claude: true, codex: true, pi: true },
    defaultTuiAgent: 'pi',
    agentCmdOverrides: { pi: `"${stub.wrapperPath}"` }
  })
  const closeAll = () =>
    page.evaluate((id) => {
      const s = window.__store!.getState()
      for (const tab of s.unifiedTabsByWorktree[id] ?? []) {
        s.closeUnifiedTab(tab.id)
      }
    }, wt)
  await closeAll()
  await expect(greetingIn(page).locator('[contenteditable="true"]').first()).toBeVisible({
    timeout: 20_000
  })
  await typeInGreeting(page, 'hello seventeen')
  await page.keyboard.press('Enter')
  const chatGroup = await expect
    .poll(
      () =>
        page.evaluate((id) => {
          const s = window.__store!.getState()
          return (
            (s.unifiedTabsByWorktree[id] ?? []).find((t) => t.contentType !== 'terminal')
              ?.groupId ?? null
          )
        }, wt),
      { timeout: 30_000 }
    )
    .not.toBeNull()
    .then(() =>
      page.evaluate(
        (id) =>
          window
            .__store!.getState()
            .unifiedTabsByWorktree[id]!.find((t) => t.contentType !== 'terminal')!.groupId,
        wt
      )
    )
  const no = page.getByRole('button', { name: /^(否|No)$/ }).last()
  await no.waitFor({ state: 'visible', timeout: 20_000 }).then(
    () => no.click(),
    () => undefined
  )
  // The chat's composer draws in a pane overlay outside its group's body; it is the only editor once the greeting left.
  const chatBox = page.locator('[contenteditable="true"]').first()
  await chatBox.waitFor({ state: 'visible', timeout: 60_000 })
  await chatBox.click()
  await page.keyboard.type('unsent chat 17')
  const landingGroup = await page.evaluate(
    ({ id, gid }) =>
      window
        .__store!.getState()
        .createEmptySplitGroup(id, gid, 'right', { activate: true, landing: true })!,
    { id: wt, gid: chatGroup }
  )
  const landingInput = page.locator(`[data-tab-group-body-id="${landingGroup}"] input`).first()
  await landingInput.waitFor({ state: 'visible', timeout: 20_000 })
  await landingInput.click()
  await page.keyboard.type('unsent landing 17')
  await page.waitForTimeout(500)
  // Marks the chat's editor and the landing's input; a remounted one comes back without the mark.
  const tagBodies = async () => {
    await chatBox.evaluate((n) => n.setAttribute('data-ui17-tag', 'kept')).catch(() => undefined)
    await landingInput
      .evaluate((n) => n.setAttribute('data-ui17-tag', 'kept'))
      .catch(() => undefined)
  }
  const kept = async (l: typeof chatBox) =>
    (await l.evaluate((n) => n.getAttribute('data-ui17-tag') === 'kept').catch(() => null)) ??
    'gone'
  const bodies = async () =>
    `chat editor kept=${await kept(chatBox)} landing input kept=${await kept(landingInput)}`
  const texts = async () => {
    const chat = (await chatBox.innerText().catch(() => '(gone)')).trim()
    const landing = await landingInput.inputValue().catch(() => '(gone)')
    return `chat="${chat}" landing="${landing}"`
  }
  await tagBodies()
  say(`item1 before first panel open: ${await texts()}; bodies ${await bodies()}`)
  await page.keyboard.press('Control+Backquote')
  await page.waitForTimeout(3000)
  say(
    `item1 after first panel open: ${await texts()}; bodies ${await bodies()}; layout ${await layoutOf(page, wt)}`
  )
  await chatBox.click().catch(() => undefined)
  await shot(page, 'item1-split-panel-open')
  await page.keyboard.press('Control+Backquote')
  await page.waitForTimeout(1000)

  // Drag-split: a terminal tab dropped below the chat's group turns that leaf into a split.
  await page.evaluate(({ id, gid }) => window.__store!.getState().createTab(id, gid), {
    id: wt,
    gid: landingGroup
  })
  await page.waitForTimeout(1500)
  await tagBodies()
  say(`item1 before tab dropped below the chat: ${await texts()}; bodies ${await bodies()}`)
  await page.evaluate(
    ({ id, gid }) => {
      const s = window.__store!.getState()
      const tab =
        (s.unifiedTabsByWorktree[id] ?? []).find(
          (t) =>
            t.contentType === 'terminal' &&
            t.groupId !== gid &&
            !(s.groupsByWorktree[id] ?? [])
              .find((g) => g.id === t.groupId)
              ?.tabOrder.some((x) => x !== t.id)
        ) ?? (s.unifiedTabsByWorktree[id] ?? []).findLast((t) => t.contentType === 'terminal')!
      s.dropUnifiedTab(tab.id, { groupId: gid, splitDirection: 'down' })
    },
    { id: wt, gid: chatGroup }
  )
  await page.waitForTimeout(2500)
  say(
    `item1 after tab dropped below the chat: chat="${(await chatBox.innerText().catch(() => '(gone)')).trim()}"; bodies ${await bodies()}; layout ${await layoutOf(page, wt)}`
  )

  // Close a pane: the terminal below the chat closes and the chat's leaf moves up a level.
  await tagBodies()
  await page.evaluate(
    ({ id, gid }) => {
      const s = window.__store!.getState()
      const lone = (s.groupsByWorktree[id] ?? []).find(
        (g) =>
          g.id !== gid &&
          g.tabOrder.length === 1 &&
          s.unifiedTabsByWorktree[id]!.find((t) => t.id === g.tabOrder[0])?.contentType ===
            'terminal'
      )
      if (lone) {
        s.closeUnifiedTab(lone.tabOrder[0]!)
      }
    },
    { id: wt, gid: chatGroup }
  )
  await page.waitForTimeout(2500)
  say(
    `item1 after a pane beside the chat closed: chat="${(await chatBox.innerText().catch(() => '(gone)')).trim()}"; bodies ${await bodies()}; layout ${await layoutOf(page, wt)}`
  )
  flush('item1')
})

// 2 and 4. The web client's greeting with the host refusing a terminal start.
test('items 2 and 4 web greeting refused', async ({ orcaPage: desktop, electronApp }) => {
  test.setTimeout(600_000)
  const count = '/tmp/ui17-count-web.txt'
  fs.rmSync(count, { force: true })
  const runs = (): number =>
    fs.existsSync(count) ? fs.readFileSync(count, 'utf8').split('\n').filter(Boolean).length : 0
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
  const step = async (label: string, fn: () => Promise<string>): Promise<void> => {
    try {
      say(`${label}: ${await fn()}`)
    } catch (error) {
      say(`${label}: ERROR ${String(error).split('\n').slice(0, 3).join(' / ')}`)
      await shot(web, `err-${label.replace(/\W+/g, '-')}`).catch(() => undefined)
    }
    await web.keyboard.press('Escape').catch(() => undefined)
  }

  // The workspace on the host is emptied, so the web client shows its own greeting and stays there.
  const emptyWorkspace = async (): Promise<void> => {
    await desktop.evaluate((id) => {
      const s = window.__store!.getState()
      for (const tab of s.unifiedTabsByWorktree[id] ?? []) {
        s.closeUnifiedTab(tab.id)
      }
    }, wt)
    await web.evaluate((id) => window.__store!.getState().setActiveWorktree(id), wt)
    await expect(greetingIn(web).getByRole('textbox').first()).toBeVisible({ timeout: 30_000 })
    await web.waitForTimeout(1000)
  }

  await step('web workspace greeting, terminal mode, Enter twice fast (healthy host)', async () => {
    await emptyWorkspace()
    await pickMode(web, /^(终端|Terminal)$/)
    await typeInGreeting(web, `echo w >> ${count}`)
    await web.keyboard.press('Enter')
    await web.keyboard.press('Enter')
    await web.waitForTimeout(10_000)
    return `command ran ${runs()} time(s); host tabs [${await hostTabs(desktop, wt)}]`
  })

  await toasts(web)
  await watchWeb(web, wt)
  await refuseTerminalStarts(web, true)
  for (const [label, run] of [
    [
      'web workspace greeting, CLI first message, host refuses',
      async () => {
        await emptyWorkspace()
        await pickMode(web, /^Pi$/)
        await typeInGreeting(web, 'hello refused seventeen')
        await web.keyboard.press('Enter')
        await shotWithToast(web, 'item2-cli-refused', workspaceRows(web))
        const during = await greetingText(web)
        await web.waitForTimeout(12_000)
        return `host tabs [${await hostTabs(desktop, wt)}]; greeting when the toast shows ${during}; after ${await greetingText(web)}; ${await boxNotice(web)}; toasts ${JSON.stringify(await toasts(web))}`
      }
    ],
    [
      'web workspace greeting, + open terminal, host refuses',
      async () => {
        await emptyWorkspace()
        await greetingIn(web).locator('[data-passero-plus-menu]').first().click()
        await web.getByRole('menuitem', { name: /(打开终端|Open terminal)/ }).click()
        await shotWithToast(web, 'item4-plus-terminal-refused', workspaceRows(web))
        await web.waitForTimeout(10_000)
        return `host tabs [${await hostTabs(desktop, wt)}]; toasts ${JSON.stringify(await toasts(web))}`
      }
    ],
    [
      'web workspace greeting, terminal mode command, host refuses',
      async () => {
        await emptyWorkspace()
        await pickMode(web, /^(终端|Terminal)$/)
        await typeInGreeting(web, 'echo refused')
        await greetingIn(web).evaluate((el) => el.setAttribute('data-ui17-tag', 'kept'))
        await webTrace(web)
        await web.keyboard.press('Enter')
        await shotWithToast(web, 'item4-terminal-mode-refused', workspaceRows(web))
        await web.waitForTimeout(10_000)
        const kept = await greetingIn(web)
          .evaluate((el) => el.getAttribute('data-ui17-tag') === 'kept')
          .catch(() => false)
        return `host tabs [${await hostTabs(desktop, wt)}]; greeting ${await greetingText(web)} same node=${kept}; toasts ${JSON.stringify(await toasts(web))}; trace ${await webTrace(web)}`
      }
    ],
    [
      'web home greeting, CLI first message to the workspace, host refuses',
      async () => {
        await goHome(web)
        await pickMode(web, /^Pi$/)
        await typeInGreeting(web, 'hello home refused')
        await web.keyboard.press('Enter')
        await web.waitForTimeout(12_000)
        return `active=${await web.evaluate(() => window.__store!.getState().activeWorktreeId?.split('/').pop() ?? 'none')}; greeting ${await greetingText(web)}; toasts ${JSON.stringify(await toasts(web))}`
      }
    ],
    [
      'web new workspace, CLI first message, host refuses',
      async () => {
        await goHome(web)
        await pickNewWorkspace(web)
        await pickMode(web, /^Pi$/)
        await typeInGreeting(web, 'hello new refused')
        const before = await workspaceCount(web)
        await web.keyboard.press('Enter')
        await web.waitForTimeout(25_000)
        await shot(web, 'item2-new-workspace-cli-refused', workspaceRows(web))
        const pending = await web.evaluate(() =>
          JSON.stringify(
            Object.values(window.__store!.getState().pendingWorktreeCreations).map((p) => p.status)
          )
        )
        await goHome(web)
        return `workspaces ${before} -> ${await workspaceCount(web)}; pending ${pending}; home greeting after ${await greetingText(web)}; toasts ${JSON.stringify(await toasts(web))}`
      }
    ]
  ] as const) {
    await step(label, run)
  }
  say(`createTerminal requests refused: ${await refuseTerminalStarts(web, false)}`)
  flush('items2-4')
})

// 3. A workspace popped out into its own window; main's greeting's + menu opens a browser and the changes there.
test('item3 plus menu in the owner window', async (// oxlint-disable-next-line no-empty-pattern -- manages its own restart session
{}, testInfo) => {
  test.setTimeout(300_000)
  const repoPath = createSeededTestRepo({ publishPath: false })
  const session = createRestartSession(testInfo, {})
  const { app, page: main } = await session.launch()
  await steadyApp(app)
  try {
    await waitForSessionReady(main)
    await dismissSetupScriptPrompts(main)
    await settings(main)
    const repo = await attachGitRepo(main, repoPath, 2)
    const name = await main.evaluate(
      (id) => window.__store!.getState().repos.find((r) => r.id === id)!.displayName,
      repo.repoId
    )
    const wt = repo.primaryWorktreeId
    const windowKey = await claimNewWindow(main, {
      kind: 'workspace',
      hostId: 'local',
      workspaceKey: wt
    })
    const ws = await findPageByWindowKey(app, windowKey)
    await waitForSessionReady(ws)
    await sizeWindows(app)
    await settings(ws)
    const ownerState = () =>
      ws.evaluate((id) => {
        const s = window.__store!.getState()
        return `tabs=[${(s.unifiedTabsByWorktree[id] ?? []).map((t) => t.contentType).join(',')}] rightSidebar=${s.rightSidebarOpen ? s.rightSidebarTab : 'closed'} active=${s.activeWorktreeId === id}`
      }, wt)
    const mainState = () =>
      main.evaluate((id) => {
        const s = window.__store!.getState()
        return `tabs=[${(s.unifiedTabsByWorktree[id] ?? []).map((t) => t.contentType).join(',')}] rightSidebar=${s.rightSidebarOpen ? s.rightSidebarTab : 'closed'}`
      }, wt)
    for (const item of [/(打开浏览器|Open browser)/, /(查看改动|View changes)/]) {
      await ws.evaluate(() => window.__store!.getState().setRightSidebarOpen(false))
      await goHome(main)
      const names = await main.evaluate(() =>
        window.__store!.getState().repos.map((r) => r.displayName)
      )
      const chip = greetingIn(main)
        .getByRole('button')
        .filter({ hasText: new RegExp(`^(${names.join('|')})$`) })
        .first()
      if ((await chip.innerText()).trim() !== name) {
        await chip.click()
        await main.getByRole('menuitem', { name }).first().click()
        await main.waitForTimeout(500)
      }
      say(
        `item3 greeting chips: ${(await greetingIn(main).locator('button').allInnerTexts()).join(' | ')}`
      )
      const before = await ownerState()
      await greetingIn(main).locator('[data-passero-plus-menu]').first().click()
      await main.getByRole('menuitem', { name: item }).click()
      await main.waitForTimeout(4000)
      say(
        `item3 ${item}: owner window ${before} -> ${await ownerState()}; main window ${await mainState()}`
      )
      await shot(
        ws,
        `item3-owner-window-${String(item).includes('浏览器') ? 'browser' : 'changes'}`
      )
    }
  } finally {
    flush('item3')
    await session.dispose(app)
    cleanupTestRepository(repoPath)
  }
})
