// UI check driver 01: shoots the dark and light palette states into SHOT_DIR (run by ../shoot.sh).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from '../../../tests/e2e/desktop/electron-fixtures/orca-app'
import { capture } from './capture'
import {
  ensureTerminalVisible,
  waitForActiveWorktree
} from '../../../tests/e2e/desktop/renderer-probes/store'

const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'ui-shots')
const PREFIX = process.env.SHOT_PREFIX ?? 'passero'
const STUB = path.join(process.cwd(), 'tests', 'e2e', 'fixtures', 'structured-pi-stub.cjs')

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
  // Paint in sRGB so pixels compare with the prototype's browser shots, not the Mac display profile.
  orcaAppExtraArgs: ['--force-color-profile=srgb'],
  screenshot: 'off',
  trace: 'off'
})

async function sizeWindow(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    for (const w of BrowserWindow.getAllWindows()) {
      w.setContentSize(1440, 900)
    }
  })
}

// Dark is the default theme, so its shots carry no theme in the name.
async function shot(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(700)
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  await capture(page, { path: path.join(SHOT_DIR, `${PREFIX}-${name.replace(/^dark-/, '')}.png`) })
}

async function setTheme(page: Page, theme: 'dark' | 'light'): Promise<void> {
  await page.evaluate(async (t) => {
    await window.__store!.getState().updateSettings({ theme: t })
  }, theme)
  await page.waitForTimeout(400)
}

async function closeOverlays(page: Page): Promise<void> {
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
}

test('ui shots', async ({ orcaPage: page, electronApp }) => {
  test.setTimeout(240_000)
  await sizeWindow(electronApp)
  await waitForActiveWorktree(page)
  await ensureTerminalVisible(page)
  await page.evaluate(async (wrapperPath) => {
    await window.__store!.getState().updateSettings({
      nativeChatProviders: { claude: true, codex: true, pi: true },
      defaultTuiAgent: 'pi',
      agentCmdOverrides: { pi: `"${wrapperPath}"` }
    })
  }, stub.wrapperPath)

  for (const theme of ['dark', 'light'] as const) {
    await setTheme(page, theme)
    await ensureTerminalVisible(page)
    await page.evaluate(() => {
      const s = window.__store!.getState()
      s.setActiveView('terminal')
    })
    await page.waitForTimeout(1200)
    await shot(page, `${theme}-terminal`)

    await page
      .getByRole('button', { name: /^(New tab|新标签页)$/ })
      .last()
      .click({ force: true })
    await expect(page.getByRole('menuitem').first()).toBeVisible()
    await page.waitForTimeout(2500)
    await shot(page, `${theme}-popover`)
    await closeOverlays(page)

    await page
      .getByRole('button', { name: /^(Help|帮助)$/ })
      .first()
      .click({ force: true })
    await page.waitForTimeout(500)
    await shot(page, `${theme}-help`)
    await closeOverlays(page)

    await page.evaluate(() => window.__store!.getState().openSettingsPage())
    await page
      .getByText(/^(Appearance|外观)$/)
      .first()
      .click({ force: true })
    await shot(page, `${theme}-settings`)
    await page.evaluate(() => window.__store!.getState().setActiveView('terminal'))

    const activeId = await page.evaluate(() => window.__store!.getState().activeWorktreeId)
    await page.evaluate(() => window.__store!.getState().setActiveWorktree(null))
    await shot(page, `${theme}-main`)
    await page.evaluate((id) => window.__store!.getState().setActiveWorktree(id), activeId)
    await page.waitForTimeout(600)
  }

  await setTheme(page, 'dark')
  await page
    .getByRole('button', { name: /^(New tab|新标签页)$/ })
    .last()
    .click({ force: true })
  await page
    .getByRole('menuitem', { name: /^Pi(?:\s|$)/i })
    .first()
    .click({ force: true })
  const chat = page.locator('[data-native-chat-root="true"]').last()
  await expect(chat).toBeVisible({ timeout: 30_000 })
  await chat.getByRole('textbox').click({ force: true })
  await page.keyboard.type('check the palette')
  await chat.getByRole('button', { name: /^(Send|发送)$/ }).click({ force: true })
  await expect(chat).toContainText('Before restart text.', { timeout: 30_000 })
  await chat.getByRole('button', { name: /^(Yes|是)$/ }).click({ force: true })
  await expect(chat).toContainText('After restart text.', { timeout: 30_000 })
  await chat.getByRole('textbox').click({ force: true })
  await page.keyboard.type('a draft in the composer')
  await shot(page, 'dark-chat')
  await setTheme(page, 'light')
  await shot(page, 'light-chat')
  await setTheme(page, 'dark')
})
