import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { test as orcaTest } from '../../../tests/e2e/desktop/electron-fixtures/orca-app'
import { CONTEXTUAL_TOUR_IDS } from '../../../src/shared/feature-education/contextual-tours/contextual-tours'
import { FEATURE_TIP_SEEN_IDS } from '../../../src/shared/feature-education/feature-tips'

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

// One-time hints come up after a timer, a count or a window focus, so two runs of one commit catch them or not by
// chance. Each page marks them all seen before the app reads them.
const SEEN_LOCAL = {
  'orca.workspaceBoardMovedHintSeen.v1': 'true',
  'orca.mobile.sidebar-onboarding-dismissed': '1',
  'orca.browser.markup-draw-hint-seen': 'true',
  'orca.bots.import-nudge-dismissed': '1',
  'orca.bots.quick-reply-nav-tip-dismissed': '1',
  'orca.orchestration.setupDismissed': '1',
  'orca.linearTicketsSkill.setupDismissed': '1'
}
const SEEN_UI = {
  featureTipsSeenIds: FEATURE_TIP_SEEN_IDS,
  contextualToursSeenIds: CONTEXTUAL_TOUR_IDS,
  contextualToursAutoEligible: false,
  starNagCompleted: true,
  updateReassuranceSeen: true,
  worktreeCardsIntroNoticeSeen: true,
  worktreeCardsV2IntroNoticeSeen: true,
  worktreeCardsMinimalDisplayIntroSeen: true,
  claudeDiffPanelNoticeSeen: true,
  botFollowUpsChangeNoticeSeen: true
}
const SEEN_SETTINGS = { languagePackSuggestionShown: true, claudeCodeThemeSyncOffer: 'settled' }
const SEEN_HINTS = `(() => {
  try {
    for (const [key, value] of Object.entries(${JSON.stringify(SEEN_LOCAL)})) localStorage.setItem(key, value)
    localStorage.setItem('orca.agentCliUpdateCard.v1', JSON.stringify({ closedAt: Date.now(), seen: [] }))
  } catch {}
  // A paired web client has no desktop bridge.
  if (!globalThis.api) return
  void globalThis.api.ui.set(${JSON.stringify(SEEN_UI)}).catch(() => {})
  void globalThis.api.settings.set(${JSON.stringify(SEEN_SETTINGS)}).catch(() => {})
})()`

/** Pins Math.random and settles one-time hints in every page the app has and opens later; call it for apps a
 *  driver launches itself. */
export async function steadyApp(app: ElectronApplication): Promise<void> {
  await app.context().addInitScript(STEADY_RANDOM)
  await app.context().addInitScript(SEEN_HINTS)
  for (const page of app.windows()) {
    await page.evaluate(STEADY_RANDOM).catch(() => {})
    await page.evaluate(SEEN_HINTS).catch(() => {})
  }
}

/** For a window a driver opens on its own session partition, which the app's init script does not reach. */
export async function steadyPage(page: Page): Promise<void> {
  await page.evaluate(STEADY_RANDOM)
  await page.evaluate(SEEN_HINTS)
}

// compare.mjs reads these annotation types from each test's results into summary.json.
export const SKIPPED_SHOT = 'ui-check skipped shot'
export const FAILED_CHECK = 'ui-check failed check'

const firstLine = (error: unknown): string =>
  String(error)
    .split('\n')
    .find((line) => line.trim()) ?? ''

/** Records a shot this runner cannot take and why. */
export function skipShot(shot: string, why: string): void {
  test.info().annotations.push({ type: SKIPPED_SHOT, description: `${shot}: ${why}` })
}

/** Records a step that threw; the driver goes on shooting and the test fails at its end. */
export function failCheck(label: string, error: unknown): void {
  test.info().annotations.push({ type: FAILED_CHECK, description: `${label}: ${firstLine(error)}` })
}

export const test = orcaTest.extend<{ settleChecks: void }>({
  electronApp: async ({ electronApp }, provideFixture) => {
    await steadyApp(electronApp)
    await provideFixture(electronApp)
  },
  settleChecks: [
    async ({}, provideFixture, testInfo) => {
      await provideFixture()
      const failed = testInfo.annotations.filter((a) => a.type === FAILED_CHECK)
      if (failed.length > 0) {
        throw new Error(`failed checks: ${failed.map((a) => a.description).join('; ')}`)
      }
    },
    { auto: true }
  ]
})
