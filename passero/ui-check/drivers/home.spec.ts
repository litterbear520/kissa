// UI check driver "home": the Router and Projects pages with the prototype's data, one shot per prototype screen
// (names match super-agent docs/html/passero-home-1216 shots so the side-by-side page pairs them).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Page } from '@stablyai/playwright-test'
import { test } from './fixture'
import { capture } from './capture'
import { HOME_APP_OPTIONS, seedHome, type HomeProbe } from './home-fixture'

const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'shots-home')
const PREFIX = process.env.SHOT_PREFIX ?? 'passero'

test.use(HOME_APP_OPTIONS)

async function shot(page: Page, name: string): Promise<void> {
  await page.mouse.move(720, 880)
  await page.waitForTimeout(1500)
  // Prompts the app raises on its own (theme matching, setup scripts) are not part of any screen.
  await page
    .getByRole('button', { name: /^(不用了|No thanks)$/ })
    .click({ timeout: 300 })
    .catch(() => undefined)
  await page.evaluate(() => {
    const s = window.__store!.getState()
    for (const repo of s.repos ?? []) {
      s.dismissSetupScriptPrompt?.(repo.id)
    }
  })
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  await capture(page, { path: path.join(SHOT_DIR, `${PREFIX}-${name}.png`) }, { keepTimes: true })
}

test('ui shots home', async ({ orcaPage: page, electronApp }) => {
  test.setTimeout(600_000)
  const { go, openWorker, rightTab, startWorker } = await seedHome(page, electronApp)
  await page.evaluate(() => window.__store!.getState().setRightSidebarOpen?.(true))
  await go({ kind: 'router' })
  await shot(page, '01-router-items')
  for (const [name, tab] of [
    ['02-router-chats', 'chats'],
    ['03-router-conn', 'connectors'],
    ['04-router-files', 'files'],
    ['05-router-report', 'view:report']
  ] as const) {
    await rightTab(tab)
    await shot(page, name)
  }
  await rightTab('items')
  await go({ kind: 'project', id: 'p1' })
  await shot(page, '06-project-chat-lead')
  await go({ kind: 'project', id: 'p2' })
  await shot(page, '07-project-term-lead')
  await go({ kind: 'project', id: 'p1' })
  await startWorker('w11')
  await openWorker('w11')
  await shot(page, '08-worker-decide')
  await page.evaluate(() => {
    const home: HomeProbe = Reflect.get(window, '__passeroHome')
    home.closePageTab('project:p1', 'w11')
  })
  await startWorker('w12')
  await openWorker('w12')
  await shot(page, '09-worker-review')
  await go({ kind: 'project', id: 'p2' })
  await startWorker('w22')
  await openWorker('w22')
  await shot(page, '10-worker-terminal')
  await go({ kind: 'projects' })
  await shot(page, '11-projects-page')
  await go({ kind: 'router' })
  await page.evaluate(() => {
    const home: HomeProbe = Reflect.get(window, '__passeroHome')
    home.openNewProjectDialog()
  })
  await shot(page, '12-new-project')
  await page.keyboard.press('Escape')
  await go({ kind: 'project', id: 'p1' })
  await page.evaluate(() => {
    const home: HomeProbe = Reflect.get(window, '__passeroHome')
    home.openHomeSettings('general', 'p1')
  })
  await shot(page, '13-settings-general')
  await page.keyboard.press('Escape')
  await go({ kind: 'router' })
  await openWorker('r4')
  await shot(page, '21-router-ask-open')
  await go({ kind: 'project', id: 'p1' })
  await page.evaluate(() => {
    const home: HomeProbe = Reflect.get(window, '__passeroHome')
    home.closePageTab('project:p1', 'w12')
    home.showPageTab('project:p1', 'conv')
  })
  await rightTab('files')
  await shot(page, '23-project-rsb-files')
  await rightTab('connectors')
  await shot(page, '24-project-rsb-conn')
  await rightTab('items')

  const escape = async () => {
    await page.keyboard.press('Escape')
    await page.waitForTimeout(400)
    await page.mouse.move(700, 500)
  }
  await go({ kind: 'router' })
  const row = page.getByText('cst-ros 语音评估', { exact: true }).first()
  await row.hover()
  await page.locator('[data-passero-row-more]').first().click()
  await shot(page, '15-pmenu')
  await escape()
  await page
    .locator('[data-tab-group-strip-id] button[aria-label]')
    .filter({ has: page.locator('svg.lucide-plus') })
    .first()
    .click()
    .catch(() => undefined)
  await shot(page, '16-tplus')
  await escape()
  await page.getByText('更多', { exact: true }).first().click()
  await shot(page, '18-more')
  await escape()
  await page.evaluate(() => {
    const home: HomeProbe = Reflect.get(window, '__passeroHome')
    home.setProjectTree(true)
  })
  await shot(page, '19-sbtree')
  await page.evaluate(() => {
    const home: HomeProbe = Reflect.get(window, '__passeroHome')
    home.setProjectTree(false)
  })
  await page.getByText('passero', { exact: true }).first().scrollIntoViewIfNeeded()
  await shot(page, '20-repos-open')
  await page
    .getByRole('button', { name: /^(添加视图|Add view)$/ })
    .first()
    .click()
  await shot(page, '22-rplus')
  await escape()
})
