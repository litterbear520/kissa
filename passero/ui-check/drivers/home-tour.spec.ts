// A walk through the Router and Projects pages by clicking, for the recording that goes with the side-by-side page.
// Frames land in TOUR_FRAMES (frame-00001.png…); ffmpeg joins them at 8 fps. Playwright's own video recording
// keeps the hidden first window from loading on macOS.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Page } from '@stablyai/playwright-test'
import { test } from './fixture'
import { HOME_APP_OPTIONS, seedHome } from './home-fixture'

test.use(HOME_APP_OPTIONS)

const FRAMES = process.env.TOUR_FRAMES ?? path.join(os.tmpdir(), 'home-tour-frames')
const pause = (page: Page, ms = 1400) => page.waitForTimeout(ms)

/** Shoots the window every 125 ms until stopped. */
function recordFrames(page: Page): () => Promise<void> {
  fs.mkdirSync(FRAMES, { recursive: true })
  let frame = 0
  let running = true
  const loop = (async () => {
    while (running) {
      const started = Date.now()
      frame += 1
      await page
        .screenshot({ path: path.join(FRAMES, `frame-${String(frame).padStart(5, '0')}.png`) })
        .catch(() => undefined)
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, 125 - (Date.now() - started))))
    }
  })()
  return async () => {
    running = false
    await loop
  }
}

async function click(page: Page, text: string | RegExp, scope = 'body'): Promise<void> {
  const target = page
    .locator(scope)
    .getByText(text, { exact: typeof text === 'string' })
    .first()
  await target.hover()
  await pause(page, 500)
  await target.click()
  await pause(page)
}

test('home tour', async ({ orcaPage: page, electronApp }) => {
  test.setTimeout(600_000)
  const { go, startWorker } = await seedHome(page, electronApp)
  await page.evaluate(() => window.__store!.getState().setRightSidebarOpen?.(true))
  await go({ kind: 'router' })
  await page
    .getByRole('button', { name: /^(不用了|No thanks)$/ })
    .click({ timeout: 2000 })
    .catch(() => undefined)
  await page.mouse.move(720, 880)
  const stop = recordFrames(page)
  await pause(page, 2000)

  const panel = '[data-passero-home-panel]'
  await click(page, '聊天')
  await click(page, '连接器')
  await click(page, '文件')
  await click(page, '开发日报')
  const items = page.getByRole('tab', { name: /^事项/ }).first()
  await items.hover()
  await pause(page, 500)
  await items.click()
  await pause(page)

  await startWorker('w11')
  await click(page, 'cst-ros 语音评估')
  await click(page, '选评估用哪个数据集', panel)
  await click(page, /^AISHELL-3 抽 500 条/)
  await pause(page, 1500)
  await click(page, 'cst-ros 语音评估', '[data-tab-group-strip-id]')

  await startWorker('w22')
  await click(page, 'Passero 开发')
  await click(page, '修 Windows 打包签名', panel)
  await pause(page, 1500)

  const allProjects = page.getByRole('button', { name: /^(全部 Projects|All Projects)$/ }).first()
  await allProjects.hover()
  await pause(page, 500)
  await allProjects.click()
  await pause(page, 2000)
  await click(page, '新建 Project')
  await page.keyboard.type('博客改版', { delay: 80 })
  await pause(page, 1500)
  await page.keyboard.press('Escape')
  await pause(page)

  await click(page, 'Router')
  await pause(page, 2000)
  await stop()
})
