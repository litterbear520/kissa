import type { Page } from '@stablyai/playwright-test'
import type { HomeProbe, seedHome } from './home-fixture'

export type ScreenContext = Awaited<ReturnType<typeof seedHome>> & { page: Page }

/**
 * One state of the Router/Projects redesign. `setup` runs once, in table order, and may build on the screens before
 * it; `view` reaches the state from the stores `setup` left (menus, scroll), so the audit can run it again after
 * restoring them. `view` returns false when the state cannot be reached yet. `leave` undoes what later screens must
 * not see. `audit`: a state only the audit visits (no screenshot, no prototype pair).
 */
export type Screen = {
  name: string
  setup?: (c: ScreenContext) => Promise<void>
  view?: (c: ScreenContext) => Promise<boolean | void>
  leave?: (c: ScreenContext) => Promise<void>
  audit?: true
}

const probe = async (page: Page, run: (home: HomeProbe) => void): Promise<void> => {
  await page.evaluate(`(${run.toString()})(window.__passeroHome)`)
}

const escape = async ({ page }: ScreenContext) => {
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  await page.mouse.move(700, 500)
}

const settings = (name: string, section: string, projectId: string | null): Screen => ({
  name,
  audit: true,
  setup: async (c) => {
    await c.go(projectId ? { kind: 'project', id: projectId } : { kind: 'router' })
    await c.page.evaluate(
      ([s, p]) => {
        const home: HomeProbe = Reflect.get(window, '__passeroHome')
        home.openHomeSettings(s as 'general', p)
      },
      [section, projectId] as const
    )
  },
  leave: async ({ page }) => {
    await page.keyboard.press('Escape')
  }
})

// Table order is run order. 17-tmenu and the audit-only settings sections come last so the screens before them
// are reached exactly as the screenshots always reached them.
export const SCREENS: Screen[] = [
  { name: '01-router-items', setup: (c) => c.go({ kind: 'router' }) },
  { name: '02-router-chats', setup: (c) => c.rightTab('chats') },
  { name: '03-router-conn', setup: (c) => c.rightTab('connectors') },
  { name: '04-router-files', setup: (c) => c.rightTab('files') },
  { name: '05-router-report', setup: (c) => c.rightTab('view:report') },
  {
    name: '06-project-chat-lead',
    setup: async (c) => {
      await c.rightTab('items')
      await c.go({ kind: 'project', id: 'p1' })
    }
  },
  { name: '07-project-term-lead', setup: (c) => c.go({ kind: 'project', id: 'p2' }) },
  {
    name: '08-worker-decide',
    setup: async (c) => {
      await c.go({ kind: 'project', id: 'p1' })
      await c.startWorker('w11')
      await c.openWorker('w11')
    }
  },
  {
    name: '09-worker-review',
    setup: async (c) => {
      await probe(c.page, (home) => home.closePageTab('project:p1', 'w11'))
      await c.startWorker('w12')
      await c.openWorker('w12')
    }
  },
  {
    name: '10-worker-terminal',
    setup: async (c) => {
      await c.go({ kind: 'project', id: 'p2' })
      await c.startWorker('w22')
      await c.openWorker('w22')
    }
  },
  { name: '11-projects-page', setup: (c) => c.go({ kind: 'projects' }) },
  {
    name: '12-new-project',
    setup: async (c) => {
      await c.go({ kind: 'router' })
      await probe(c.page, (home) => home.openNewProjectDialog())
    },
    leave: async ({ page }) => {
      await page.keyboard.press('Escape')
    }
  },
  {
    name: '13-settings-general',
    setup: async (c) => {
      await c.go({ kind: 'project', id: 'p1' })
      await probe(c.page, (home) => home.openHomeSettings('general', 'p1'))
    },
    leave: async ({ page }) => {
      await page.keyboard.press('Escape')
    }
  },
  {
    name: '21-router-ask-open',
    setup: async (c) => {
      await c.go({ kind: 'router' })
      await c.openWorker('r4')
    },
    leave: ({ page }) =>
      probe(page, (home) => {
        home.closePageTab('router', 'r4')
        home.showPageTab('router', 'conv')
      })
  },
  {
    name: '23-project-rsb-files',
    setup: async (c) => {
      await c.go({ kind: 'project', id: 'p1' })
      await probe(c.page, (home) => {
        home.closePageTab('project:p1', 'w12')
        home.showPageTab('project:p1', 'conv')
      })
      await c.rightTab('files')
    }
  },
  {
    name: '24-project-rsb-conn',
    setup: (c) => c.rightTab('connectors'),
    leave: (c) => c.rightTab('items')
  },
  {
    name: '15-pmenu',
    setup: (c) => c.go({ kind: 'router' }),
    view: async ({ page }) => {
      await page.getByText('cst-ros 语音评估', { exact: true }).first().hover()
      await page.locator('[data-passero-row-more]').first().click()
    },
    leave: escape
  },
  {
    name: '16-tplus',
    view: async ({ page }) => {
      await page
        .locator('[data-tab-group-strip-id] button[aria-label]')
        .filter({ has: page.locator('svg.lucide-plus') })
        .first()
        .click()
        .catch(() => undefined)
    },
    leave: escape
  },
  {
    name: '18-more',
    view: async ({ page }) => {
      await page.getByText('更多', { exact: true }).first().click()
    },
    leave: escape
  },
  {
    name: '19-sbtree',
    view: ({ page }) => probe(page, (home) => home.setProjectTree(true)),
    leave: ({ page }) => probe(page, (home) => home.setProjectTree(false))
  },
  {
    name: '20-repos-open',
    view: ({ page }) => page.getByText('passero', { exact: true }).first().scrollIntoViewIfNeeded()
  },
  {
    name: '22-rplus',
    view: async ({ page }) => {
      await page
        .getByRole('button', { name: /^(添加视图|Add view)$/ })
        .first()
        .click()
    },
    leave: escape
  },
  {
    // The ⋯ after the Project's name in its first tab. Contract for the app: the trigger carries data-passero-tab-more.
    name: '17-tmenu',
    setup: (c) => c.go({ kind: 'project', id: 'p1' }),
    view: async ({ page }) => {
      const more = page.locator('[data-passero-tab-more]').first()
      if ((await more.count()) === 0) {
        return false
      }
      await more.click()
      return true
    },
    leave: escape
  },
  settings('14-settings-notifications', 'notifications', 'p1'),
  settings('14-settings-memory-router', 'memory', null),
  settings('14-settings-memory-project', 'memory', 'p1'),
  settings('14-settings-usage', 'usage', 'p1')
]
