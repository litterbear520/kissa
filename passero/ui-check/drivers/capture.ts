import type { Page } from '@stablyai/playwright-test'

type ScreenshotOptions = NonNullable<Parameters<Page['screenshot']>[0]>

const STAR_PROMPT = /Enjoying Orca\?|喜欢 Orca 吗？/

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
  return page.screenshot({ animations: 'disabled', caret: 'hide', ...options })
}
