import type { Page } from '@stablyai/playwright-test'

// The prototype's three Bots (core.js BOTS), each made through the app's own bots.create.
const BOTS = [
  { name: '巧克力', avatar: 'mascot:A1', avatarColor: '#5a4636' },
  { name: '香草', avatar: 'mascot:E1', avatarColor: '#4d5a4a' },
  { name: '草莓', avatar: 'mascot:A1', avatarColor: '#5a3644' }
]

export async function addBots(page: Page): Promise<void> {
  // Newest first in the sidebar, so the last made shows first.
  await page.evaluate(async (bots) => {
    for (const bot of bots.toReversed()) {
      const response = await window.api.runtime.call({
        method: 'bots.create',
        params: { ...bot, agent: 'claude' }
      })
      if (!response || typeof response !== 'object' || !('result' in response)) {
        throw new Error(`bots.create failed: ${JSON.stringify(response)}`)
      }
    }
  }, BOTS)
}
