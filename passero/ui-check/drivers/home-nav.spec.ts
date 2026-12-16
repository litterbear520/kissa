import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, type Page } from '@stablyai/playwright-test'
import { test } from './fixture'
import { capture } from './capture'
import { HOME_APP_OPTIONS, seedHome, type HomeProbe } from './home-fixture'

// Drives page navigation in the real app: page tabs by kind (terminal, chat, gone) and leaving the Projects list.
const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'shots-home-nav')
const PREFIX = process.env.SHOT_PREFIX ?? 'passero'

test.use(HOME_APP_OPTIONS)

async function shot(page: Page, name: string): Promise<void> {
  await page.mouse.move(720, 880)
  await page.waitForTimeout(1200)
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  await capture(
    page,
    { path: path.join(SHOT_DIR, `${PREFIX}-nav-${name}.png`) },
    { keepTimes: true }
  )
}

type Seen = {
  route: string | null
  sidebarOpen: boolean
  activeWorktreeId: string | null
  frontTab: { id: string; entityId: string; contentType: string } | null
  onTab: string | null
  overlay: boolean
}

function seen(page: Page): Promise<Seen> {
  return page.evaluate(() => {
    const home: HomeProbe = Reflect.get(window, '__passeroHome')
    const s = window.__store!.getState()
    const route = home.store.getState().route
    const wt = s.activeWorktreeId
    const group = wt
      ? (s.groupsByWorktree[wt] ?? []).find((g) => g.id === s.activeGroupIdByWorktree[wt])
      : null
    const tab = group
      ? (s.unifiedTabsByWorktree[wt!] ?? []).find((t) => t.id === group.activeTabId)
      : null
    const on = document.querySelector('[data-hp-page-tab="on"]')
    return {
      route: route ? (route.kind === 'project' ? `project:${route.id}` : route.kind) : null,
      sidebarOpen: s.rightSidebarOpen,
      activeWorktreeId: wt,
      frontTab: tab ? { id: tab.id, entityId: tab.entityId, contentType: tab.contentType } : null,
      onTab: on?.textContent?.trim() ?? null,
      overlay: Boolean(document.querySelector('[data-hp="pjl"], [data-hp="guide"]'))
    }
  })
}

function log(name: string, value: unknown): void {
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  fs.appendFileSync(path.join(SHOT_DIR, 'nav-checks.jsonl'), `${JSON.stringify({ name, value })}\n`)
}

test('ui shots home nav', async ({ orcaPage: page, electronApp }) => {
  test.setTimeout(600_000)
  const { go, startWorker } = await seedHome(page, electronApp)
  await page.evaluate(() => window.__store!.getState().setRightSidebarOpen?.(true))
  const lead = await page.evaluate(() => {
    const home: HomeProbe = Reflect.get(window, '__passeroHome')
    return home.store.getState().projects.find((p) => p.id === 'p1')!.leadSession!
  })

  // 3. The Projects list closes the right sidebar; picking the open workspace ends it and gives the sidebar back.
  await go({ kind: 'projects' })
  let now = await seen(page)
  log('projects-open', now)
  expect(now).toMatchObject({ route: 'projects', sidebarOpen: false, overlay: true })
  await shot(page, '01-projects')
  await page.locator(`[role="option"][data-worktree-id="${now.activeWorktreeId}"]`).first().click()
  await page.waitForTimeout(800)
  now = await seen(page)
  log('projects-after-reselect', now)
  expect(now).toMatchObject({ route: null, sidebarOpen: true, overlay: false })
  await shot(page, '02-after-reselect')

  // Another view ends it too.
  await go({ kind: 'projects' })
  await page.evaluate(() => window.__store!.getState().setActiveView('settings'))
  await page.waitForTimeout(500)
  now = await seen(page)
  log('projects-after-view', now)
  expect(now).toMatchObject({ route: null, overlay: false })
  await page.evaluate(() => window.__store!.getState().setActiveView('terminal'))

  // A card opens its Project on the Lead's tab.
  await go({ kind: 'projects' })
  await page.locator('[data-hp="pg-card"]', { hasText: 'cst-ros 语音评估' }).click()
  await page.waitForTimeout(800)
  now = await seen(page)
  log('card-open', now)
  expect(now).toMatchObject({ route: 'project:p1', sidebarOpen: true, overlay: false })
  expect(now.activeWorktreeId).toBe(lead.worktreeId)
  expect(now.frontTab?.entityId).toBe(lead.tabId)
  await shot(page, '03-card-open')

  // 2. A terminal Lead: another tab in front, then the Lead's page tab brings it back and shows as selected.
  await page.evaluate((worktreeId) => {
    window.__store!.getState().createTab(worktreeId, undefined, undefined, { id: 'nav-extra' })
  }, lead.worktreeId)
  await page.waitForTimeout(600)
  await page.locator('[data-hp-page-tab]', { hasText: 'cst-ros 语音评估' }).first().click()
  await page.waitForTimeout(600)
  now = await seen(page)
  log('terminal-lead', now)
  expect(now.frontTab?.entityId).toBe(lead.tabId)
  expect(now.onTab).toContain('cst-ros 语音评估')

  // 3. The panel's main-chat row goes back to the Lead from a Worker tab.
  await startWorker('w11')
  await page.evaluate(() => {
    const home: HomeProbe = Reflect.get(window, '__passeroHome')
    home.openWorkerTab('w11')
  })
  await page.waitForTimeout(800)
  const worker = await seen(page)
  log('worker-open', worker)
  await page.evaluate(() => {
    const home: HomeProbe = Reflect.get(window, '__passeroHome')
    home.actions.setRightTab('chats')
  })
  await page.locator('[data-hp="it"]', { hasText: '主对话' }).first().click()
  await page.waitForTimeout(800)
  now = await seen(page)
  log('main-chat-row', now)
  expect(worker.frontTab?.entityId).not.toBe(lead.tabId)
  expect(now.frontTab?.entityId).toBe(lead.tabId)
  await page.evaluate(() => {
    const home: HomeProbe = Reflect.get(window, '__passeroHome')
    home.actions.setRightTab('items')
  })

  // 2. A Lead whose tab is gone (here a chat tab the store does not keep without its session) says so.
  await page.evaluate((worktreeId) => {
    const home: HomeProbe = Reflect.get(window, '__passeroHome')
    const hs = home.store.getState()
    home.store.setState({
      projects: hs.projects.map((p) =>
        p.id === 'p1'
          ? {
              ...p,
              leadSession: { worktreeId, tabId: null, hostId: null, chatSessionId: 'nav-gone-chat' }
            }
          : p
      )
    })
  }, lead.worktreeId)
  await page.locator('[data-hp-page-tab]', { hasText: 'cst-ros 语音评估' }).first().click()
  await page.waitForTimeout(800)
  const goneLead = await page.locator('[data-sonner-toast]').allTextContents()
  log('gone-lead-toast', goneLead)
  expect(goneLead.some((t) => t.includes('cst-ros 语音评估'))).toBe(true)
  await shot(page, '04-gone-lead')

  // 2. A Worker whose tab is gone reopens through its Dispatch, which says why when it has none; an item with no
  // session says it is not open. Neither is silent.
  await page.evaluate(() => {
    const home: HomeProbe = Reflect.get(window, '__passeroHome')
    const s = home.store.getState()
    home.store.setState({
      items: {
        ...s.items,
        w12: { ...s.items.w12!, session: { ...s.items.w12!.session!, tabId: 'nav-closed-tab' } }
      }
    })
    home.openWorkerTab('w12')
  })
  await page.waitForTimeout(1500)
  const goneToast = await page.locator('[data-sonner-toast]').allTextContents()
  log('gone-worker-toast', goneToast)
  expect(goneToast.length).toBeGreaterThan(0)
  await shot(page, '05-gone-worker')
  await page.evaluate(() => {
    const home: HomeProbe = Reflect.get(window, '__passeroHome')
    const s = home.store.getState()
    home.store.setState({
      projects: s.projects.map((p) => (p.id === 'p2' ? { ...p, leadSession: null } : p))
    })
  })
  await go({ kind: 'project', id: 'p2' })
  await page.waitForTimeout(1200)
  const noLead = await page.locator('[data-sonner-toast]').allTextContents()
  log('no-lead-toast', noLead)
  expect(noLead.some((t) => t.includes('Passero 开发'))).toBe(true)
  await shot(page, '06-no-lead')

  // 18. With every Project archived, the list keeps its switch and reaches the archived ones.
  await page.evaluate(() => {
    const home: HomeProbe = Reflect.get(window, '__passeroHome')
    const s = home.store.getState()
    home.store.setState({ projects: s.projects.map((p) => ({ ...p, archived: true })) })
  })
  await go({ kind: 'projects' })
  await page.getByRole('button', { name: '已归档' }).click()
  await page.waitForTimeout(500)
  const cards = await page.locator('[data-hp="pg-card"]').count()
  log('archived-cards', cards)
  expect(cards).toBeGreaterThan(0)
  await shot(page, '07-only-archived')
})
