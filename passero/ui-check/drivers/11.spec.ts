// UI check driver 11: shoots the bot page tabs states into SHOT_DIR (run by ../shoot.sh).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { test } from './fixture'
import {
  ensureTerminalVisible,
  waitForActiveWorktree
} from '../../../tests/e2e/desktop/renderer-probes/store'
import { installClaudeStubForGolden } from '../../../tests/e2e/golden-journeys/multi-window/multi-window-bot-golden-setup'
import { claimNewWindow } from '../../../tests/e2e/golden-journeys/multi-window/multi-window-golden-steps'
import { capture } from './capture'
import type { ActiveRightSidebarTab } from '../../../src/shared/ui-chrome/ui-chrome-types'
import { findPageByWindowKey } from '../../../tests/e2e/golden-journeys/multi-window/multi-window-golden-assertions'

const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'ui-shots-11')
const PREFIX = process.env.SHOT_PREFIX ?? 'passero'
const stub = installClaudeStubForGolden(fs.mkdtempSync(path.join(os.tmpdir(), 'ui11-bin-')))

test.use({
  launchEnv: { PATH: [stub.binDir, process.env.PATH ?? ''].join(path.delimiter) },
  orcaAppExtraArgs: ['--force-color-profile=srgb'],
  screenshot: 'off',
  trace: 'off'
})

function note(line: string): void {
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  fs.appendFileSync(path.join(SHOT_DIR, 'notes.txt'), `${line}\n`)
  console.log(`UI11 ${line}`)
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
  await page.waitForTimeout(900)
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  await capture(page, { path: path.join(SHOT_DIR, `${PREFIX}-${name}.png`), scale: 'css' })
}

async function createBot(page: Page, name: string): Promise<{ id: string; home: string }> {
  return page.evaluate(async (botName) => {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: bots.create answers with its new bot as the result; a failed call has no bot and throws below
    const response = (await window.api.runtime.call({
      method: 'bots.create',
      params: { name: botName, agent: 'claude', avatar: 'mascot:A1' }
    })) as { result?: { bot?: { id: string; folderWorkspaceId: string } } }
    const bot = response?.result?.bot
    if (!bot) {
      throw new Error(`bots.create failed: ${JSON.stringify(response)}`)
    }
    return { id: bot.id, home: `folder:${bot.folderWorkspaceId}` }
  }, name)
}

const state = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const s = window.__store!.getState()
    const visible = (el: Element): boolean => {
      const r = el.getBoundingClientRect()
      return r.width > 0 && r.height > 0
    }
    const rsb = [
      ...document.querySelectorAll('[data-right-sidebar-panel-column] [data-activity-item-id]')
    ]
      .filter((el) => el.tagName === 'BUTTON' && visible(el))
      .map((el) => el.getAttribute('data-activity-item-id'))
    const botTabs = [...document.querySelectorAll('[data-passero-bot-tab]')]
      .filter(visible)
      .map(
        (el) =>
          `${el.getAttribute('data-passero-bot-tab')}${el.getAttribute('data-state') === 'on' ? '*' : ''}`
      )
    const panel =
      document.querySelector('[data-passero-bot-panel]')?.getAttribute('data-passero-bot-panel') ??
      'none'
    const rsbShown = Boolean(document.querySelector('[data-right-sidebar-panel-column]'))
    const focus = document.activeElement?.closest('[data-passero-bot-panel]')
      ? 'panel'
      : (document.activeElement?.tagName ?? 'none')
    const toggles = [...document.querySelectorAll('button.sidebar-toggle')].filter(visible).length
    const spacers = [...document.querySelectorAll('[style*="window-controls-width"]')].filter(
      visible
    ).length
    return `spacers=${spacers} toggles=${toggles} rsbOpen=${s.rightSidebarOpen} rsbTab=${s.rightSidebarTab} rsbShown=${rsbShown} rsbStrip=${rsb.join(',')} botTabs=${botTabs.join(',')} panel=${panel} focus=${focus}`
  })

async function selectBotTab(page: Page, id: string): Promise<boolean> {
  const tab = page.locator(`[data-passero-bot-tab="${id}"]`)
  if (await tab.count()) {
    await tab.first().click({ force: true })
    await page.waitForTimeout(1200)
    return true
  }
  return false
}

test('ui shots 11', async ({ orcaPage: page, electronApp }) => {
  test.setTimeout(400_000)
  await sizeWindow(electronApp)
  await waitForActiveWorktree(page)
  await ensureTerminalVisible(page)
  await page.evaluate(async (wrapperPath) => {
    await window.__store!.getState().updateSettings({
      nativeChatProviders: { claude: true, codex: true },
      defaultTuiAgent: 'claude',
      claudeCodeThemeSyncOffer: 'settled',
      agentCmdOverrides: { claude: wrapperPath },
      uiLanguage: 'zh',
      theme: 'dark'
    })
  }, stub.wrapperPath)

  const bots = []
  for (const name of ['Atlas', 'Birch', 'Cedar']) {
    bots.push(await createBot(page, name))
  }
  note(`bots: ${bots.map((b) => b.home).join(' ')}`)
  // The first start fails without a turn; a sent message retries it, as the setup card says.
  for (const bot of bots.toReversed()) {
    await page.evaluate((key) => {
      const s = window.__store!.getState()
      s.setActiveView('terminal')
      s.setActiveWorktree(key)
    }, bot.home)
    await page.waitForTimeout(2500)
    const chat = page.locator('[data-native-chat-root="true"]:visible').first()
    try {
      await chat.getByRole('textbox').click({ force: true, timeout: 10_000 })
      await page.keyboard.type('你好')
      await page.keyboard.press('Enter')
      await chat.getByText('Stub reply.').first().waitFor({ timeout: 20_000 })
      note(`home chat replied: ${bot.home}`)
    } catch (error) {
      note(`home chat no reply: ${bot.home} ${String(error).slice(0, 120)}`)
    }
  }
  // A reply can land after the loop moved on and leave that bot unread; one more visit each settles it.
  await page.waitForTimeout(3000)
  for (const bot of bots.toReversed()) {
    await page.evaluate((key) => window.__store!.getState().setActiveWorktree(key), bot.home)
    await page.waitForTimeout(1500)
  }
  const later = page.getByRole('button', { name: /^(稍后|Later)$/ })
  if (await later.count()) {
    await later.first().click({ force: true })
  }
  const home = bots[0].home
  await page.evaluate((key) => {
    const s = window.__store!.getState()
    s.setActiveView('terminal')
    s.setActiveWorktree(key)
  }, home)
  await page.waitForTimeout(4000)

  const tabs: ActiveRightSidebarTab[] = [
    'bot-activity',
    'bot-chats',
    'bot-people',
    'bot-connectors',
    'explorer'
  ]
  const names = ['home', 'chats', 'people', 'connectors', 'files']
  const mode = process.env.SHOT_MODE ?? 'after'
  if (mode === 'before') {
    for (const [i, tab] of tabs.entries()) {
      await page.evaluate((t) => {
        const s = window.__store!.getState()
        s.setRightSidebarTab(t)
        s.setRightSidebarOpen(true)
      }, tab)
      await page.waitForTimeout(1500)
      await shot(page, `before-${names[i]}`)
      note(`before ${tab}: ${await state(page)}`)
    }
    await page.evaluate(() => window.__store!.getState().setRightSidebarOpen(false))
    await page.waitForTimeout(800)
    await shot(page, 'before-closed')
    note(`before closed: ${await state(page)}`)
    return
  }

  for (const theme of ['dark', 'light'] as const) {
    await page.evaluate(async (t) => {
      const s = window.__store!.getState()
      await s.updateSettings({ theme: t })
      s.setRightSidebarOpen(false)
    }, theme)
    await page.waitForTimeout(800)
    for (const [i, tab] of tabs.entries()) {
      const found = await selectBotTab(page, tab)
      if (theme === 'dark' || i === 0) {
        await shot(page, `${theme}-${names[i]}`)
      }
      note(`${theme} ${tab} found=${found}: ${await state(page)}`)
    }
  }
  await page.evaluate(async () => window.__store!.getState().updateSettings({ theme: 'dark' }))

  // Reselecting the shown chat from the Chats list goes back to it.
  await selectBotTab(page, 'bot-chats')
  await page
    .locator('[data-passero-bot-panel]')
    .getByText('Home Chat', { exact: true })
    .first()
    .click({ force: true })
  await page.waitForTimeout(1200)
  note(`current chat reselected from Chats: ${await state(page)}`)
  // Ways back to the chat: the selected tab again, Escape in the panel, the active strip tab.
  await selectBotTab(page, 'bot-chats')
  await selectBotTab(page, 'bot-chats')
  note(`selected tab again: ${await state(page)}`)
  await selectBotTab(page, 'bot-activity')
  await page
    .locator('[data-passero-bot-panel]')
    .click({ position: { x: 600, y: 500 }, force: true })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(600)
  note(`escape in panel: ${await state(page)}`)
  await selectBotTab(page, 'bot-activity')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(600)
  note(`escape on tab row: ${await state(page)}`)
  await selectBotTab(page, 'bot-activity')
  await page.locator('[data-tab-id]').first().click({ force: true })
  await page.waitForTimeout(800)
  note(`active strip tab clicked: ${await state(page)}`)
  await shot(page, 'dark-chat-mode')
  await selectBotTab(page, 'explorer')
  note(
    `files rows: ${await page
      .locator('[data-passero-bot-panel]')
      .innerText()
      .then((s) => s.split('\n').slice(0, 6).join(' | '))}`
  )
  await page
    .locator('[data-passero-bot-panel]')
    .getByText('AGENTS.md', { exact: true })
    .click({ force: true })
  await page.waitForTimeout(1500)
  note(
    `file opened from Files: ${await state(page)} activeFile=${await page.evaluate(() => window.__store!.getState().activeFileId)}`
  )
  await page.evaluate(() => window.__store!.getState().showRightSidebarSearch())
  await page.waitForTimeout(1200)
  note(
    `search shortcut action on bot page: ${await state(page)} search=${await page.locator('[data-passero-bot-panel] input').count()}`
  )
  await shot(page, 'dark-files-search')
  await page.keyboard.press('Escape')
  await page.locator('[data-tab-id]').first().click({ force: true })
  await page.waitForTimeout(600)

  // Routes other code takes: a Needs-you reveal, Settings' Connectors link, the sidebar toggle.
  await selectBotTab(page, 'bot-chats')
  await page.evaluate(() => window.__store!.getState().setRightSidebarTab('bot-connectors'))
  await page.waitForTimeout(1000)
  note(`route bot-connectors: ${await state(page)}`)
  await page.evaluate(() => window.__store!.getState().setRightSidebarTab('bot-activity'))
  await page.waitForTimeout(1000)
  note(`route bot-activity: ${await state(page)}`)
  await page.evaluate(() => window.__store!.getState().setRightSidebarOpen(true))
  await page.waitForTimeout(1000)
  await shot(page, 'dark-sidebar-open')
  note(`sidebar open on bot page: ${await state(page)}`)
  await page.evaluate(() => window.__store!.getState().setRightSidebarOpen(false))

  // A project workspace keeps its right sidebar and toggle.
  const projectId = await page.evaluate(() => {
    const s = window.__store!.getState()
    const id = Object.values(s.worktreesByRepo).flat()[0]?.id ?? null
    if (id) {
      s.setActiveWorktree(id)
    }
    return id
  })
  await page.waitForTimeout(1500)
  note(`project workspace ${projectId}: ${await state(page)}`)
  await page.evaluate(() => window.__store!.getState().setRightSidebarOpen(true))
  await page.waitForTimeout(800)
  note(`project workspace sidebar opened: ${await state(page)}`)
  await page.evaluate((key) => window.__store!.getState().setActiveWorktree(key), home)
  await page.waitForTimeout(1500)
  note(`back on bot page: ${await state(page)}`)
  await page.evaluate((id) => id && window.__store!.getState().setActiveWorktree(id), projectId)
  await page.waitForTimeout(1500)
  note(`project workspace again: ${await state(page)}`)
  await page.evaluate(() => window.__store!.getState().setRightSidebarOpen(false))
  await page.waitForTimeout(600)
  await page.evaluate((key) => window.__store!.getState().setActiveWorktree(key), bots[1].home)
  await page.waitForTimeout(1500)
  note(`first visit to another bot with the sidebar closed: ${await state(page)}`)
  await page.evaluate((id) => id && window.__store!.getState().setActiveWorktree(id), projectId)
  await page.waitForTimeout(1200)
  await page.evaluate((key) => {
    const s = window.__store!.getState()
    s.setActiveWorktree(key)
    s.setRightSidebarTab('bot-activity')
    s.setRightSidebarOpen(true)
  }, home)
  await page.waitForTimeout(2500)
  note(`home opened from another workspace, 2.5s later: ${await state(page)}`)
  await selectBotTab(page, 'bot-connectors')
  await page
    .getByRole('button', { name: /^(添加连接器|Add connector)$/ })
    .first()
    .click({ force: true })
  await page.waitForTimeout(1500)
  note(
    `add connector dialog: ${await state(page)} dialogs=${await page.locator('[role="dialog"]').count()}`
  )
  await shot(page, 'dark-add-connector')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(600)
  note(`after closing the dialog: ${await state(page)}`)
  await page.evaluate((key) => window.__store!.getState().setActiveWorktree(key), home)
  await page.waitForTimeout(1500)

  // A bot window: the same page popped out.
  const botWindowKey = await claimNewWindow(page, {
    kind: 'bot',
    hostId: 'local',
    homeWorkspaceKey: home,
    botId: bots[0].id
  })
  const botPage = await findPageByWindowKey(electronApp, botWindowKey)
  await sizeWindow(electronApp)
  await botPage.waitForTimeout(4000)
  await selectBotTab(botPage, 'bot-chats')
  await shot(botPage, 'bot-window-chats')
  note(`bot window: ${await state(botPage)}`)
})
