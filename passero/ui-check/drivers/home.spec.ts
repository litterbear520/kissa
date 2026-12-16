import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Page } from '@stablyai/playwright-test'
import { test } from './fixture'
import { capture } from './capture'
import { HOME_APP_OPTIONS, seedHome } from './home-fixture'
import { SCREENS, type ScreenContext } from './home-screens'

const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'shots-home')
const PREFIX = process.env.SHOT_PREFIX ?? 'passero'

test.use(HOME_APP_OPTIONS)

async function shot(page: Page, name: string): Promise<void> {
  await page.mouse.move(720, 880)
  await page.waitForTimeout(1500)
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
  const c: ScreenContext = { page, ...(await seedHome(page, electronApp)) }
  await page.evaluate(() => window.__store!.getState().setRightSidebarOpen?.(true))
  for (const screen of SCREENS.filter((s) => !s.audit)) {
    await screen.setup?.(c)
    if ((await screen.view?.(c)) === false) {
      console.log(`[home] ${screen.name}: missing in app, no shot`)
    } else {
      await shot(page, screen.name)
    }
    await screen.leave?.(c)
  }
})
