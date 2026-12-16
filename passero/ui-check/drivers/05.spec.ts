// UI check driver 05: shoots the model picker and effort states into SHOT_DIR (run by ../shoot.sh).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { skipShot, test } from './fixture'
import {
  ensureTerminalVisible,
  waitForActiveWorktree
} from '../../../tests/e2e/desktop/renderer-probes/store'
import { dismissSetupScriptPrompts } from '../../../tests/e2e/workspaces/sidebar/sidebar-setup-prompt'
import { capture } from './capture'

const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'shots05')
const STUB = path.join(process.cwd(), 'tests', 'e2e', 'fixtures', 'structured-pi-stub.cjs')
const CLAUDE_STUB = path.join(
  process.cwd(),
  'passero',
  'ui-check',
  'drivers',
  'claude-model-list-stub.cjs'
)
const notes: string[] = []

function createPiStubBin(): { binDir: string; wrapperPath: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-shots-pi-'))
  const binDir = path.join(dir, 'bin')
  fs.mkdirSync(path.join(dir, 'sessions'), { recursive: true })
  fs.mkdirSync(binDir, { recursive: true })
  const wrapperPath = path.join(binDir, 'pi')
  const cmd = `"${process.execPath}" "${STUB}" "${path.join(dir, 'pi.jsonl')}" "${path.join(dir, 'sessions')}"`
  fs.writeFileSync(wrapperPath, `#!/bin/sh\nexec ${cmd} "$@"\n`)
  fs.chmodSync(wrapperPath, 0o755)
  // The same Claude models on every runner, whether or not a real claude is installed.
  fs.writeFileSync(
    path.join(binDir, 'claude'),
    `#!/bin/sh\nexec "${process.execPath}" "${CLAUDE_STUB}" "$@"\n`,
    { mode: 0o755 }
  )
  return { binDir, wrapperPath }
}

const stub = createPiStubBin()
test.use({
  launchEnv: { PATH: [stub.binDir, process.env.PATH ?? ''].join(path.delimiter) },
  orcaAppExtraArgs: ['--force-color-profile=srgb', '--force-device-scale-factor=1'],
  screenshot: 'off',
  trace: 'off'
})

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
  await page.waitForTimeout(900)
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  await capture(page, { path: path.join(SHOT_DIR, `passero-${name}.png`) })
}

const picker = (page: Page) => page.locator('[data-passero-model-picker]').last()
const pill = (page: Page) =>
  page
    .locator('[data-native-chat-root="true"]')
    .last()
    .locator('button:has([data-composer-label])')
    .last()

async function openPicker(page: Page): Promise<void> {
  if (
    !(await picker(page)
      .isVisible()
      .catch(() => false))
  ) {
    await pill(page).click()
  }
  await expect(picker(page)).toBeVisible({ timeout: 10_000 })
  await page.waitForTimeout(600)
}

async function closePicker(page: Page): Promise<void> {
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
}

async function runningAnimations(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    document.getAnimations().map((animation) => {
      const effect = animation.effect instanceof KeyframeEffect ? animation.effect : null
      const props = new Set(
        (effect?.getKeyframes() ?? []).flatMap((frame) =>
          Object.keys(frame).filter(
            (key) => !['offset', 'easing', 'composite', 'computedOffset'].includes(key)
          )
        )
      )
      const name = 'animationName' in animation ? String(animation.animationName) : 'transition'
      return `${name}[${[...props].join(',')}]`
    })
  )
}

const TOP_EFFORT = { claude: 'Max', codex: 'Ultra', antigravity: 'Extra high' } as const
const topLevel = (label: keyof typeof TOP_EFFORT): string =>
  TOP_EFFORT[label].toLowerCase().replace(' ', '')

async function browse(page: Page, agent: RegExp): Promise<boolean> {
  const tab = picker(page).getByRole('tab', { name: agent })
  if (!(await tab.count())) {
    return false
  }
  await tab.first().click()
  await page.waitForTimeout(1500)
  return true
}

/** Moves the effort slider to the level named `level` with the keyboard, staged on a browsed agent. */
async function effortTo(page: Page, level: string): Promise<string | null> {
  const slider = picker(page).getByRole('slider').first()
  if (!(await slider.count()) || (await slider.getAttribute('aria-disabled')) === 'true') {
    return null
  }
  await slider.focus()
  await page.keyboard.press('Home')
  for (let i = 0; i < 10; i++) {
    const now = await slider.getAttribute('aria-valuetext')
    if (now === level) {
      break
    }
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(120)
  }
  return slider.getAttribute('aria-valuetext')
}

test('ui shots 05', async ({ orcaPage: page, electronApp }) => {
  test.setTimeout(420_000)
  await sizeWindow(electronApp)
  await dismissSetupScriptPrompts(page)
  await waitForActiveWorktree(page)
  await ensureTerminalVisible(page)
  await page.evaluate(async (wrapperPath) => {
    await window.__store!.getState().updateSettings({
      uiLanguage: 'zh',
      theme: 'dark',
      nativeChatProviders: { claude: true, codex: true, pi: true },
      defaultTuiAgent: 'pi',
      agentCmdOverrides: { pi: `"${wrapperPath}"` }
    })
  }, stub.wrapperPath)
  await page.waitForTimeout(1500)
  await page.evaluate(() => window.__store!.getState().setRightSidebarOpen(false))
  for (const name of ['No thanks', '不用了']) {
    const b = page.getByRole('button', { name, exact: true })
    if (await b.isVisible().catch(() => false)) {
      await b.click()
    }
  }

  // A Pi chat (the repo's stub) with one exchange, so the composer holds a live session.
  await page
    .getByRole('button', { name: /^(New tab|新标签页)$/ })
    .last()
    .click({ force: true })
  const piItem = page.getByRole('menuitem', { name: /^Pi(?:\s|$|（)/i }).first()
  await expect(piItem).toBeVisible({ timeout: 30_000 })
  await piItem.click({ force: true })
  const chat = page.locator('[data-native-chat-root="true"]').last()
  await expect(chat).toBeVisible({ timeout: 30_000 })
  await chat.getByRole('textbox').click({ force: true })
  await page.keyboard.type('hello')
  await page.keyboard.press('Enter')
  // The stub's turn stops on a confirm dialog in place of the composer; answer it so the composer returns.
  const yes = chat.getByRole('button', { name: /^(Yes|是)$/ })
  await expect(yes).toBeVisible({ timeout: 30_000 })
  await yes.click({ force: true })
  await expect(chat).toContainText('After restart text.', { timeout: 30_000 })
  await page.waitForTimeout(2000)
  // The star prompt toast sits over the composer's right end.
  for (const name of ['稍后', 'Later']) {
    const later = page.getByRole('button', { name, exact: true })
    if (await later.isVisible().catch(() => false)) {
      await later.click()
    }
  }
  await page.waitForTimeout(600)
  await page.mouse.move(700, 300)
  await shot(page, 'chat-pill')

  await openPicker(page)
  notes.push(
    `tabs: ${(
      await picker(page)
        .getByRole('tab')
        .evaluateAll((tabs) => tabs.map((t) => t.getAttribute('aria-label')))
    ).join(' | ')}`
  )
  notes.push(
    `open on: ${await picker(page).getByRole('tab', { selected: true }).getAttribute('aria-label')}`
  )
  await shot(page, 'picker-open')
  const listBox = async () => {
    const box = await picker(page).locator('[data-passero-model-list]').boundingBox()
    const tabs = await picker(page).locator('[role="tablist"]').boundingBox()
    return `list h=${Math.round(box?.height ?? 0)} tabs y=${Math.round(tabs?.y ?? 0)}`
  }
  notes.push(`pi: ${await listBox()}`)
  await page.keyboard.type('G')
  await page.waitForTimeout(600)
  notes.push(`search G: ${await listBox()}`)
  await shot(page, 'picker-search')
  await page.keyboard.press('Backspace')

  for (const [agent, label] of [
    [/^Claude$/, 'claude'],
    [/^Codex$/, 'codex'],
    [/^Antigravity$/, 'antigravity']
  ] as const) {
    // Claude comes from the stub; Codex and Antigravity need their real CLIs, which a CI runner lacks.
    if (!(await browse(page, agent))) {
      notes.push(`${label}: no tab`)
      for (const name of [`${label}-browsed`, `${label}-${topLevel(label)}`]) {
        skipShot(`passero-${name}.png`, `the model picker has no ${agent.source.slice(1, -1)} tab`)
      }
      continue
    }
    const rows = await picker(page).locator('[cmdk-item]').allInnerTexts()
    const slider = picker(page).getByRole('slider').first()
    const levels = (await slider.count())
      ? await slider.evaluate(
          (el) =>
            `${el.getAttribute('aria-valuemin')}..${el.getAttribute('aria-valuemax')} now ${el.getAttribute('aria-valuetext')}`
        )
      : 'no slider'
    const modes = await picker(page)
      .locator('[data-passero-mode]')
      .evaluateAll((els) =>
        els.map(
          (el) =>
            `${el.getAttribute('data-passero-mode')}${el.hasAttribute('disabled') ? '(off)' : ''}`
        )
      )
    notes.push(`${label}: ${await listBox()}`)
    notes.push(
      `${label}: rows=${rows.map((r) => r.trim()).join(' / ')} slider=${levels} modes=${modes.join(',') || 'none'}`
    )
    await shot(page, `${label}-browsed`)
    const top = TOP_EFFORT[label]
    const reached = await effortTo(page, top)
    notes.push(`${label}: slider to ${top} -> ${reached}`)
    if (reached) {
      await page.mouse.move(700, 200)
      await shot(page, `${label}-${topLevel(label)}`)
    } else {
      skipShot(
        `passero-${label}-${topLevel(label)}.png`,
        `the ${label} effort slider is missing or off`
      )
    }
    if (label === 'claude' && reached === 'Max') {
      notes.push(`animations open at Max: ${(await runningAnimations(page)).join(' ')}`)
      await closePicker(page)
      notes.push(
        `animations closed: ${(await runningAnimations(page)).filter((a) => a.startsWith('passero')).join(' ') || 'none'}`
      )
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await openPicker(page)
      await browse(page, agent)
      await effortTo(page, 'Max')
      notes.push(
        `animations open at Max, reduced motion: ${(await runningAnimations(page)).filter((a) => a.startsWith('passero')).join(' ') || 'none'}`
      )
      await page.emulateMedia({ reducedMotion: 'no-preference' })
    }
  }
  await openPicker(page)
  notes.push(`before pending: ${await listBox()}`)
  // The pending switch, Claude at Max in 1280 and Claude at High in light need the Claude tab.
  if (await browse(page, /^Claude$/)) {
    await picker(page).getByRole('option').first().click()
    await page.waitForTimeout(1200)
    notes.push(
      `pending notice: ${
        (await picker(page)
          .getByRole('button', { name: /^(Cancel|取消)$/ })
          .count()) > 0
      }`
    )
    notes.push(`after pending: ${await listBox()}`)
    await shot(page, 'picker-pending')
    await closePicker(page)

    await sizeWindow(electronApp, 1280, 800)
    await page.waitForTimeout(800)
    await openPicker(page)
    await browse(page, /^Claude$/)
    await effortTo(page, 'Max')
    await shot(page, 'picker-1280')
    await closePicker(page)

    await sizeWindow(electronApp)
    await page.evaluate(async () => window.__store!.getState().updateSettings({ theme: 'light' }))
    await page.waitForTimeout(1200)
    await openPicker(page)
    await browse(page, /^Claude$/)
    await effortTo(page, 'High')
    await shot(page, 'picker-light')
    await closePicker(page)
  } else {
    notes.push('claude: no tab, skipped picker-pending, picker-1280 and picker-light')
    for (const name of ['picker-pending', 'picker-1280', 'picker-light']) {
      skipShot(`passero-${name}.png`, 'the model picker has no Claude tab')
    }
    await closePicker(page)
  }

  await page.evaluate(async () => window.__store!.getState().updateSettings({ theme: 'dark' }))
  await page.evaluate(() => window.__store!.getState().setActiveWorktree(null))
  await page.waitForTimeout(1500)
  await shot(page, 'greeting')
  const greetingPill = page
    .locator('.max-w-\\[720px\\]')
    .last()
    .locator('button[aria-haspopup="menu"]')
    .last()
  notes.push(`greeting pill: ${await greetingPill.getAttribute('aria-label')}`)
  await greetingPill.click()
  await expect(picker(page)).toBeVisible({ timeout: 10_000 })
  await page.waitForTimeout(800)
  notes.push(
    `greeting tabs: ${(
      await picker(page)
        .getByRole('tab')
        .evaluateAll((tabs) => tabs.map((t) => t.getAttribute('aria-label')))
    ).join(' | ')}`
  )
  await shot(page, 'greeting-picker')
  await closePicker(page)

  const listHeight = async () =>
    Math.round((await picker(page).locator('[data-passero-model-list]').boundingBox())?.height ?? 0)
  await sizeWindow(electronApp, 1440, 420)
  await page.waitForTimeout(800)
  await greetingPill.click()
  await expect(picker(page)).toBeVisible({ timeout: 10_000 })
  await page.waitForTimeout(800)
  notes.push(`greeting at 420 tall: list h=${await listHeight()}`)
  await shot(page, 'greeting-short')
  await sizeWindow(electronApp, 1440, 900)
  await page.waitForTimeout(1200)
  notes.push(`same picker after growing to 900: list h=${await listHeight()}`)
  await closePicker(page)

  fs.writeFileSync(path.join(SHOT_DIR, 'notes.txt'), `${notes.join('\n')}\n`)
})
