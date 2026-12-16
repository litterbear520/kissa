// UI check driver 14: shoots the bot page tab order states into SHOT_DIR (run by ../shoot.sh).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test as plainTest } from '@stablyai/playwright-test'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { steadyApp, test } from './fixture'
import { createRestartSession } from '../../../tests/e2e/desktop/electron-fixtures/orca-restart'
import {
  waitForActiveWorktree,
  waitForSessionReady
} from '../../../tests/e2e/desktop/renderer-probes/store'
import { installClaudeStubForGolden } from '../../../tests/e2e/golden-journeys/multi-window/multi-window-bot-golden-setup'
import { claimNewWindow } from '../../../tests/e2e/golden-journeys/multi-window/multi-window-golden-steps'
import { capture } from './capture'
import { findPageByWindowKey } from '../../../tests/e2e/golden-journeys/multi-window/multi-window-golden-assertions'

const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'ui-shots-14')
const PREFIX = process.env.SHOT_PREFIX ?? 'passero'
const stub = installClaudeStubForGolden(fs.mkdtempSync(path.join(os.tmpdir(), 'ui14-bin-')))

test.use({
  launchEnv: { PATH: [stub.binDir, process.env.PATH ?? ''].join(path.delimiter) },
  orcaAppExtraArgs: ['--force-color-profile=srgb'],
  screenshot: 'off',
  trace: 'off'
})

function note(line: string): void {
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  fs.appendFileSync(path.join(SHOT_DIR, 'notes.txt'), `${line}\n`)
  console.log(`UI14 ${line}`)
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

async function shot(page: Page, name: string, moveMouse = true): Promise<void> {
  if (moveMouse) {
    await page.mouse.move(700, 450)
  }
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

async function openBotPage(page: Page, home: string): Promise<void> {
  await page.evaluate((key) => {
    const s = window.__store!.getState()
    s.setActiveView('terminal')
    s.setActiveWorktree(key)
  }, home)
  await page.waitForTimeout(3000)
}

const state = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const s = window.__store!.getState()
    const visible = (el: Element): boolean => {
      const r = el.getBoundingClientRect()
      return r.width > 0 && r.height > 0
    }
    const botTabs = [...document.querySelectorAll('[data-passero-bot-tab]')]
      .filter(visible)
      .map(
        (el) =>
          `${el.getAttribute('data-passero-bot-tab')}${el.getAttribute('data-state') === 'on' ? '*' : ''}`
      )
    const panel =
      document.querySelector('[data-passero-bot-panel]')?.getAttribute('data-passero-bot-panel') ??
      'none'
    const menu = [
      ...document.querySelectorAll('[data-passero-bot-tab-menu] [role="menuitem"]')
    ].map(
      (el) => `${(el.textContent ?? '').trim()}${el.hasAttribute('data-disabled') ? '(off)' : ''}`
    )
    const live = [...document.querySelectorAll('[id^="DndLiveRegion"]')]
      .map((el) => (el.textContent ?? '').trim())
      .join('|')
    const focus =
      document.activeElement?.getAttribute('data-passero-bot-tab') ??
      document.activeElement?.tagName ??
      'none'
    return `botTabs=${botTabs.join(',')} panel=${panel} botOrder=${JSON.stringify(s.activityBarBotOrder)} order=${JSON.stringify(s.activityBarOrder)} menu=${menu.join('/') || 'closed'} live=${live || '-'} focus=${focus}`
  })

async function tabCenter(page: Page, id: string): Promise<{ x: number; y: number }> {
  const box = await page.locator(`[data-passero-bot-tab="${id}"]`).first().boundingBox()
  if (!box) {
    throw new Error(`no tab ${id}`)
  }
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function drag(page: Page, from: string, to: string, release = true): Promise<void> {
  const a = await tabCenter(page, from)
  const b = await tabCenter(page, to)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(a.x + 8, a.y, { steps: 4 })
  await page.mouse.move(b.x + 6, b.y + 3, { steps: 16 })
  await page.waitForTimeout(400)
  if (release) {
    await page.mouse.up()
    await page.waitForTimeout(900)
  }
}

test('ui shots 14', async ({ orcaPage: page, electronApp }) => {
  test.setTimeout(300_000)
  await sizeWindow(electronApp)
  await waitForActiveWorktree(page)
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
  for (const bot of bots.toReversed()) {
    await openBotPage(page, bot.home)
    const chat = page.locator('[data-native-chat-root="true"]:visible').first()
    try {
      await chat.getByRole('textbox').click({ force: true, timeout: 10_000 })
      await page.keyboard.type('你好')
      await page.keyboard.press('Enter')
      await chat.getByText('Stub reply.').first().waitFor({ timeout: 20_000 })
    } catch (error) {
      note(`home chat no reply: ${bot.home} ${String(error).slice(0, 120)}`)
    }
  }
  const later = page.getByRole('button', { name: /^(稍后|Later)$/ })
  if (await later.count()) {
    await later.first().click({ force: true })
  }
  const home = bots[0].home
  await openBotPage(page, home)
  await page.evaluate(() => window.__store!.getState().setRightSidebarOpen(false))
  await page.waitForTimeout(800)

  // 1. Never reordered: the prototype order.
  note(`default: ${await state(page)}`)
  await shot(page, 'before-drag')
  await page.locator('[data-passero-bot-tab="bot-activity"]').first().click()
  await page.waitForTimeout(1200)
  note(`Home selected: ${await state(page)}`)
  await shot(page, 'home-selected')
  await page.locator('[data-passero-bot-tab="bot-activity"]').first().click({ button: 'right' })
  await page.waitForTimeout(700)
  note(`menu on selected Home: ${await state(page)}`)
  await shot(page, 'menu-on-selected', false)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(500)
  await page.locator('[data-passero-bot-tab="bot-activity"]').first().click()
  await page.waitForTimeout(900)
  note(`Home clicked again: ${await state(page)}`)

  // 2. Drag Chats past Connectors; the screen reader hears the pick-up and drop.
  const pick = await tabCenter(page, 'bot-chats')
  await page.mouse.move(pick.x, pick.y)
  await page.mouse.down()
  await page.mouse.move(pick.x + 8, pick.y, { steps: 4 })
  await page.waitForTimeout(400)
  note(`picked up: ${await state(page)}`)
  await page.mouse.up()
  await page.waitForTimeout(600)
  note(`dropped in place: ${await state(page)}`)
  await drag(page, 'bot-chats', 'bot-connectors', false)
  note(`mid drag: ${await state(page)}`)
  await shot(page, 'dragging', false)
  await page.mouse.up()
  await page.waitForTimeout(900)
  note(`after drag (no panel should open): ${await state(page)}`)
  await shot(page, 'after-drag')

  // 2b. Escape mid-drag with a panel open cancels the drag and keeps the panel.
  await page.locator('[data-passero-bot-tab="bot-activity"]').first().click()
  await page.waitForTimeout(900)
  await drag(page, 'bot-chats', 'explorer', false)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  await page.mouse.up()
  await page.waitForTimeout(900)
  note(`Escape mid-drag with Home open: ${await state(page)}`)
  await page.locator('[data-passero-bot-tab="bot-activity"]').first().click()
  await page.waitForTimeout(700)
  note(`Home clicked to close: ${await state(page)}`)

  // 3. Right-click menu.
  const homeTab = page.locator('[data-passero-bot-tab="bot-activity"]').first()
  await homeTab.click({ button: 'right' })
  await page.waitForTimeout(700)
  note(`menu on Home: ${await state(page)}`)
  await shot(page, 'menu', false)
  await page.getByRole('menuitem', { name: /^(右移|Move right)$/ }).click()
  await page.waitForTimeout(800)
  note(`after Move right on Home: ${await state(page)}`)
  const filesTab = page.locator('[data-passero-bot-tab="explorer"]').first()
  await filesTab.click({ button: 'right' })
  await page.waitForTimeout(600)
  note(`menu on last tab: ${await state(page)}`)
  await page.getByRole('menuitem', { name: /^(左移|Move left)$/ }).click()
  await page.waitForTimeout(800)
  note(`after Move left on Files: ${await state(page)}`)

  // 4. Keyboard: Shift+F10 and the ContextMenu key open the same menu.
  await page.locator('[data-passero-bot-tab]').first().focus()
  await page.keyboard.press('Shift+F10')
  await page.waitForTimeout(700)
  note(`Shift+F10 on first tab: ${await state(page)}`)
  await shot(page, 'keyboard-menu', false)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  // Radix moves menu focus on a timer after each key; reading at once can catch the previous item (loop-14-menu.spec.ts).
  await page.waitForTimeout(300)
  note(
    `keyboard menu highlighted: ${await page.evaluate(() => document.querySelector('[data-passero-bot-tab-menu] [data-highlighted]')?.textContent ?? 'none')}`
  )
  await page.keyboard.press('Escape')
  await page.waitForTimeout(500)
  note(`after Escape: ${await state(page)}`)
  await page.locator('[data-passero-bot-tab]').nth(1).focus()
  await page.keyboard.press('ContextMenu')
  await page.waitForTimeout(700)
  note(`ContextMenu key on second tab: ${await state(page)}`)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(500)
  // Arrow keys still move focus along the row.
  await page.locator('[data-passero-bot-tab]').first().focus()
  await page.keyboard.press('ArrowRight')
  note(`ArrowRight from first tab: ${await state(page)}`)
  // Click still selects a tab after all this.
  await page.locator('[data-passero-bot-tab="bot-connectors"]').first().click()
  await page.waitForTimeout(900)
  note(`click Connectors: ${await state(page)}`)
  await page.locator('[data-passero-bot-tab="bot-connectors"]').first().click()
  await page.waitForTimeout(700)

  // 5. Another bot's page uses the same order.
  await openBotPage(page, bots[1].home)
  note(`another bot: ${await state(page)}`)
  // 6. An order saved by the old right sidebar (plugin ids mixed in) applies to the row.
  await page.evaluate(() => {
    const s = window.__store!.getState()
    s.setActivityBarBotOrder([
      'bot-chats',
      'plugin:x:panel',
      'explorer',
      'bot-activity',
      'bot-connectors'
    ])
    s.setActivityBarOrder(['checks', 'explorer'])
  })
  await page.waitForTimeout(700)
  note(`old sidebar order: ${await state(page)}`)
  await drag(page, 'explorer', 'bot-connectors')
  note(`drag Files to the end over an old order: ${await state(page)}`)
  // 7. Reset tab order goes back to the prototype order.
  await page.locator('[data-passero-bot-tab]').first().click({ button: 'right' })
  await page.waitForTimeout(600)
  await page.getByRole('menuitem', { name: /^(重置标签页顺序|Reset tab order)$/ }).click()
  await page.waitForTimeout(800)
  note(`after Reset: ${await state(page)}`)
  await page.locator('[data-passero-bot-tab]').first().click({ button: 'right' })
  await page.waitForTimeout(600)
  note(`menu after Reset: ${await state(page)}`)
  await page.keyboard.press('Escape')

  // 8. A bot window shows the saved order too.
  await drag(page, 'explorer', 'bot-activity')
  note(`before bot window: ${await state(page)}`)
  await openBotPage(page, home)
  const botWindowKey = await claimNewWindow(page, {
    kind: 'bot',
    hostId: 'local',
    homeWorkspaceKey: home,
    botId: bots[0].id
  })
  const botPage = await findPageByWindowKey(electronApp, botWindowKey)
  await sizeWindow(electronApp)
  await botPage.waitForTimeout(4000)
  note(`bot window: ${await state(botPage)}`)
  await shot(botPage, 'bot-window')
  await drag(botPage, 'bot-chats', 'bot-activity')
  note(`bot window after drag: ${await state(botPage)}`)
  await page.waitForTimeout(1500)
  note(`main window after bot window drag: ${await state(page)}`)
  await openBotPage(page, bots[2].home)
  note(`main window, another bot after bot window drag: ${await state(page)}`)
})

// oxlint-disable-next-line no-empty-pattern -- Playwright test callbacks require object destructuring here.
plainTest('ui14 order survives restart', async ({}, testInfo) => {
  plainTest.setTimeout(240_000)
  const session = createRestartSession(testInfo, {
    PATH: [stub.binDir, process.env.PATH ?? ''].join(path.delimiter)
  })
  let app: ElectronApplication | undefined
  try {
    const first = await session.launch()
    await steadyApp(first.app)
    app = first.app
    await waitForSessionReady(first.page)
    await first.page.evaluate(async () =>
      window.__store!.getState().updateSettings({ uiLanguage: 'zh', theme: 'dark' })
    )
    const bot = await createBot(first.page, 'Atlas')
    await openBotPage(first.page, bot.home)
    // What the old right sidebar wrote after a drag there.
    await first.page.evaluate(() =>
      window
        .__store!.getState()
        .setActivityBarBotOrder(['bot-connectors', 'bot-activity', 'bot-chats', 'explorer'])
    )
    await first.page.waitForTimeout(1500)
    note(`restart run, launch 1 with an old sidebar order: ${await state(first.page)}`)
    await session.close(first.app)
    app = undefined

    const second = await session.launch()
    await steadyApp(second.app)
    app = second.app
    await waitForSessionReady(second.page)
    await openBotPage(second.page, bot.home)
    note(`launch 2 (old order after restart): ${await state(second.page)}`)
    await second.page
      .locator('[data-passero-bot-tab="explorer"]')
      .first()
      .click({ button: 'right' })
    await second.page.waitForTimeout(600)
    await second.page.getByRole('menuitem', { name: /^(左移|Move left)$/ }).click()
    await second.page.waitForTimeout(1500)
    note(`launch 2 after Move left on Files: ${await state(second.page)}`)
    await session.close(second.app)
    app = undefined

    const third = await session.launch()
    await steadyApp(third.app)
    app = third.app
    await waitForSessionReady(third.page)
    await openBotPage(third.page, bot.home)
    note(`launch 3 (order set in the row, after restart): ${await state(third.page)}`)
  } finally {
    await session.dispose(app)
  }
})
