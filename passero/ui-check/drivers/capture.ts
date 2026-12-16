import fs from 'node:fs'
import path from 'node:path'
import type { Page } from '@stablyai/playwright-test'
import { test } from '@stablyai/playwright-test'

type ScreenshotOptions = NonNullable<Parameters<Page['screenshot']>[0]>

// Probe state the drivers leave on a page's window or on the main process's globalThis.
declare global {
  var __ui06Dialogs: number
  var __ui12Dialogs: number
  var __ui16Dialogs: number
  var __fileInputClicks: number
  var __singleBody: Element | null
  var __mainBody: Element | null
  var __probes: Record<string, Element | null | undefined>
  var __ui17Creates: string[] | undefined
  var __ui17Rec: boolean | undefined
  var __ui17Refuse: boolean | undefined
  var __ui17Refused: number | undefined
  var __ui17Patched: boolean | undefined
  var __ui21Fail: boolean | undefined
  var __ui21Failed: number | undefined
  var __ui21FailPatched: boolean | undefined
  var __ui21Hold: number | undefined
  var __ui21HoldPatched: boolean | undefined
  var __uiCheckToasts: string[] | undefined
  var __uiCheckToastWatch: boolean | undefined
  var __uiCheckTrace: string[] | undefined
  var __uiCheckRefuse: boolean | undefined
  var __uiCheckRefused: number | undefined
  var __uiCheckPatched: boolean | undefined
  var __uiCheckRenamed: [Text, string][] | undefined
}

export type RpcRequestProbe = { method?: string; params?: Record<string, unknown> }

const STAR_PROMPT = /Enjoying Orca\?|喜欢 Orca 吗？/
// compare.mjs lists shots of this annotation type as unsettled.
const UNSETTLED_SHOT = 'ui-check unsettled shot'
const SETTLE_INTERVAL_MS = 250
const SETTLE_TIMEOUT_MS = 5000

/** Shoots until two shots in a row are pixel-identical, as toHaveScreenshot does; past the timeout the last one. */
async function settledScreenshot(
  page: Page,
  options: ScreenshotOptions
): Promise<{ shot: Buffer; settled: boolean }> {
  const deadline = Date.now() + SETTLE_TIMEOUT_MS
  let shot = await page.screenshot(options)
  while (Date.now() < deadline) {
    await page.waitForTimeout(SETTLE_INTERVAL_MS)
    const next = await page.screenshot(options)
    if (next.equals(shot)) {
      return { shot, settled: true }
    }
    shot = next
  }
  return { shot, settled: false }
}

/** Every driver shot goes through here, so two runs of one commit give the same pixels. */
export async function capture(page: Page, options: ScreenshotOptions): Promise<Buffer> {
  // The star prompt comes up after an upstream count of agent runs; settle it and hide a card already shown.
  await page
    .evaluate((source) => {
      try {
        void window.api.ui.set({ starNagCompleted: true })
      } catch {
        // A paired web client has no desktop bridge.
      }
      const prompt = new RegExp(source)
      for (const card of document.querySelectorAll<HTMLElement>('.notification-card-stack > *')) {
        if (prompt.test(card.textContent ?? '')) {
          card.style.display = 'none'
        }
      }
    }, STAR_PROMPT.source)
    .catch(() => {})
  // A blinking terminal cursor is caught on or off by chance; a steady one draws the same every time.
  const unblinked = await page
    .evaluate(async () => {
      const store = window.__store?.getState()
      if (!store?.settings || store.settings.terminalCursorBlink === false) {
        return false
      }
      await store.updateSettings({ terminalCursorBlink: false })
      return true
    })
    .catch(() => false)
  if (unblinked) {
    await page.waitForTimeout(500)
  }
  await page.evaluate(steadyText)
  // The prompt cache countdown ticks every second; its digits are fixed-width, so the mask box stays put.
  const mask = [
    ...(options.mask ?? []),
    page.locator('.tabular-nums:has(> svg.lucide-timer) > span')
  ]
  try {
    const { path: file, ...rest } = options
    const image = await settledScreenshot(page, {
      animations: 'disabled',
      caret: 'hide',
      ...rest,
      mask
    })
    if (file) {
      fs.writeFileSync(file, image.shot)
    }
    if (!image.settled) {
      test.info().annotations.push({
        type: UNSETTLED_SHOT,
        description: file ? path.basename(file) : 'screenshot'
      })
    }
    return image.shot
  } finally {
    await page.evaluate(() => {
      for (const [node, text] of globalThis.__uiCheckRenamed ?? []) {
        node.nodeValue = text
      }
      globalThis.__uiCheckRenamed = undefined
    })
  }
}

// For the shot only, the page's text shows clock times (message times, HH:MM) as 12:00 and a label of seconds or
// minutes ago (现在, 1 分钟, 2m ago) as 现在 or now: how long a driver took to get there decides those.
function steadyText(): void {
  const RECENT = /^(现在|刚刚|now|just now|\d+\s*(秒|分钟|s|sec|m|min)(\s*(前|ago))?)$/i
  const renamed: [Text, string][] = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    // The prompt cache countdown (fixed-width digits) is masked instead: it re-renders every second.
    if (node.parentElement?.closest('.tabular-nums:has(> svg.lucide-timer)')) {
      continue
    }
    const text = node.nodeValue ?? ''
    const label = text.trim()
    const next = RECENT.test(label)
      ? text.replace(label, /[\u4e00-\u9fff]/.test(label) ? '现在' : 'now')
      : text.replace(/(?<![\d:])\d{1,2}:\d{2}(?::\d{2})?(?![\d:])/g, '12:00')
    if (next !== text && node instanceof Text) {
      renamed.push([node, text])
      node.nodeValue = next
    }
  }
  globalThis.__uiCheckRenamed = renamed
}
