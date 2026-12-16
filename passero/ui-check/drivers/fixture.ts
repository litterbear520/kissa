import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { test as orcaTest } from '../../../tests/e2e/desktop/electron-fixtures/orca-app'

// New workspaces get a random sea-creature name, and the sidebar sorts by name. Math.random in the app's pages
// restarts one fixed sequence at the start of every synchronous run of code: the call that picks the name gets the
// same number each time however often other code called Math.random before, and calls within one run still differ.
const STEADY_RANDOM = `(() => {
  if (globalThis.__uiCheckSteadyRandom) return
  globalThis.__uiCheckSteadyRandom = true
  let seed = 0
  let started = false
  Math.random = () => {
    if (!started) {
      started = true
      seed = 0x2545f491
      queueMicrotask(() => {
        started = false
      })
    }
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
})()`

/** Pins Math.random in every page the app has and opens later; call it for apps a driver launches itself. */
export async function steadyApp(app: ElectronApplication): Promise<void> {
  await app.context().addInitScript(STEADY_RANDOM)
  for (const page of app.windows()) {
    await page.evaluate(STEADY_RANDOM).catch(() => {})
  }
}

/** For a window a driver opens on its own session partition, which the app's init script does not reach. */
export async function steadyPage(page: Page): Promise<void> {
  await page.evaluate(STEADY_RANDOM)
}

export const test = orcaTest.extend({
  electronApp: async ({ electronApp }, provideFixture) => {
    await steadyApp(electronApp)
    await provideFixture(electronApp)
  }
})
