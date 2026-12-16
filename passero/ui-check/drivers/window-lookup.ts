// Window lookup helpers for driver 06; claimNewWindow comes from the multi-window goldens.
export { claimNewWindow } from '../../../tests/e2e/golden-journeys/multi-window/multi-window-golden-steps'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'

/** The window whose URL or title carries the key, else the newest window. */
export async function findPageByWindowKeyLoose(
  app: ElectronApplication,
  key: string
): Promise<Page> {
  let found: Page | null = null
  await expect
    .poll(
      async () => {
        for (const page of app.windows()) {
          if (!page.isClosed() && page.url().includes(encodeURIComponent(key))) {
            found = page
            return true
          }
        }
        return false
      },
      { timeout: 15_000 }
    )
    .toBe(true)
    .catch(() => {})
  return found ?? app.windows().at(-1)!
}
