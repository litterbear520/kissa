// UI check driver 02: shoots the left sidebar states into SHOT_DIR (run by ../shoot.sh).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { test } from '../../../tests/e2e/desktop/electron-fixtures/orca-app'
import { waitForActiveWorktree } from '../../../tests/e2e/desktop/renderer-probes/store'
import { capture } from './capture'
import type { GlobalSettings } from '../../../src/shared/settings/global-settings-types'

const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'shots02')
const PREFIX = process.env.SHOT_PREFIX ?? 'passero'
const notes: string[] = []

// claude and codex on PATH never start a real CLI.
const stubDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-shots-02-bin-'))
for (const name of ['claude', 'codex']) {
  fs.writeFileSync(path.join(stubDir, name), `#!/bin/sh\necho "${name} stub: $*"\nsleep 600\n`, {
    mode: 0o755
  })
}

test.use({
  launchEnv: { PATH: [stubDir, process.env.PATH ?? ''].join(path.delimiter) },
  orcaAppExtraArgs: ['--force-color-profile=srgb', '--force-device-scale-factor=1'],
  screenshot: 'off',
  trace: 'off'
})

type Clip = { x: number; y: number; width: number; height: number }

async function sizeWindow(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    for (const w of BrowserWindow.getAllWindows()) {
      w.setContentSize(1440, 900)
    }
  })
}

async function shot(page: Page, name: string, style = '', clip?: Clip): Promise<void> {
  await page.waitForTimeout(800)
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  await capture(page, {
    path: path.join(SHOT_DIR, `${style}${PREFIX}-${name}.png`),
    ...(clip ? { clip } : {})
  })
}

async function setSettings(page: Page, settings: Partial<GlobalSettings>): Promise<void> {
  await page.evaluate(async (s) => {
    await window.__store!.getState().updateSettings(s)
  }, settings)
  await page.waitForTimeout(500)
}

const cardStyle = (style: 'v2' | 'v1' | 'classic') => ({
  experimentalNewWorktreeCardStyle: style !== 'classic',
  experimentalWorktreeCardV2: style === 'v2'
})

// Sessions under both workspaces: running, waiting for you and done, two with a prompt cache countdown.
async function seedSessions(page: Page): Promise<void> {
  await page.evaluate(() => {
    const store = window.__store!
    const state = store.getState()
    const repo = state.repos[0]
    const worktrees = [...(state.worktreesByRepo[repo.id] ?? [])].sort((a, b) =>
      a.isMainWorktree === b.isMainWorktree ? 0 : a.isMainWorktree ? -1 : 1
    )
    const sessions = [
      {
        wt: 0,
        agentType: 'claude',
        state: 'working' as const,
        prompt: '修复会话重启：失败时自动重试',
        cache: 4 * 60_000 + 12_000
      },
      { wt: 0, agentType: 'codex', state: 'waiting' as const, prompt: '代码审查：启动重试' },
      {
        wt: 1,
        agentType: 'claude',
        state: 'working' as const,
        prompt: 'Passero UI设计优化方向',
        cache: 2 * 60_000 + 48_000
      },
      { wt: 1, agentType: 'antigravity', state: 'working' as const, prompt: '整窗原型六个方案' },
      { wt: 1, agentType: 'codex', state: 'done' as const, prompt: '实现底部终端面板' }
    ]
    const now = Date.now()
    const tabsByWorktree = { ...state.tabsByWorktree }
    const cacheTimerByKey: Record<string, number> = {}
    const keys: { paneKey: string; worktreeId: string; s: (typeof sessions)[number] }[] = []
    sessions.forEach((s, index) => {
      const worktreeId = worktrees[s.wt]!.id
      const tabId = `shot-tab-${index}`
      const paneKey = `${tabId}:00000000-0000-4000-8000-00000000000${index}`
      tabsByWorktree[worktreeId] = [
        ...(tabsByWorktree[worktreeId] ?? []),
        {
          id: tabId,
          ptyId: null,
          worktreeId,
          title: s.prompt,
          customTitle: null,
          color: null,
          sortOrder: 100 + index,
          createdAt: now
        }
      ]
      if (s.cache) {
        cacheTimerByKey[paneKey] = now - (5 * 60_000 - s.cache)
      }
      keys.push({ paneKey, worktreeId, s })
    })
    store.setState({
      tabsByWorktree,
      cacheTimerByKey: { ...state.cacheTimerByKey, ...cacheTimerByKey }
    })
    for (const { paneKey, worktreeId, s } of keys) {
      store
        .getState()
        .setAgentStatus(
          paneKey,
          { state: s.state, prompt: s.prompt, agentType: s.agentType },
          s.agentType,
          undefined,
          {
            worktreeId
          }
        )
    }
  })
  await setSettings(page, { promptCacheTimerEnabled: true, promptCacheTtlMs: 5 * 60_000 })
}

async function goHome(page: Page): Promise<void> {
  await page.evaluate(() => window.__store!.getState().setActiveWorktree(null))
  await page.mouse.move(900, 600)
}

test('ui shots 02', async ({ orcaPage: page, electronApp }) => {
  test.setTimeout(300_000)
  await sizeWindow(electronApp)
  await page.evaluate(() => localStorage.setItem('orca.workspaceBoardMovedHintSeen.v1', 'true'))
  await page.reload()
  await waitForActiveWorktree(page)
  await setSettings(page, { uiLanguage: 'zh', theme: 'dark', ...cardStyle('v2') })
  const decline = page.getByRole('button', { name: /^(不用了|No thanks)$/ })
  await decline.click({ timeout: 8000 }).catch(() => undefined)
  await page.evaluate(() => {
    const s = window.__store!.getState()
    const dismiss: ((id: string) => void) | undefined = s.dismissSetupScriptPrompt
    for (const repo of s.repos ?? []) {
      dismiss?.(repo.id)
    }
  })
  await seedSessions(page)
  const mainId = await page.evaluate(() => window.__store!.getState().activeWorktreeId)
  const sidebar = page.locator('#workspace-list-region')
  // Hover the main workspace's title, the first worktree card in the project.
  const mainTitle = page
    .locator(`[role="option"][data-worktree-id="${mainId}"]`)
    .first()
    .getByText('main', { exact: true })
    .first()

  await goHome(page)
  await decline.click({ timeout: 3000 }).catch(() => undefined)
  await shot(page, 'home')
  notes.push(
    `home: ${JSON.stringify(await page.evaluate(() => ({ active: window.__store!.getState().activeWorktreeId })))}`
  )

  // The accepted crop starts 280px below the sidebar region's top and spans the project header and its session rows.
  const box = (await sidebar.boundingBox())!
  const header = (await sidebar
    .getByText(/^(项目|Projects)$/)
    .first()
    .boundingBox())!
  notes.push(`projects header at sidebar+${Math.round(header.y - box.y)}`)
  await shot(page, 'sessions-zoom', '', { x: box.x, y: box.y + 280, width: box.width, height: 340 })

  const projectRow = page.locator('[data-repo-header-id]').first()
  await projectRow.hover()
  await shot(page, 'project-hover')

  await projectRow
    .getByRole('button', { name: /^(Project actions for \S+|\S+ 的项目操作)$/ })
    .first()
    .click()
  await page.waitForTimeout(600)
  notes.push(`project ⋯ menu: ${(await page.getByRole('menuitem').allInnerTexts()).join(' | ')}`)
  await shot(page, 'project-menu')
  await page.keyboard.press('Escape')
  // The menu hands focus back to its ⋯ trigger after it closes; blur after that, or the row keeps its buttons and ring.
  await page.waitForTimeout(600)
  await page.evaluate(() => {
    const active = document.activeElement
    if (active instanceof HTMLElement) {
      active.blur()
    }
  })

  await page.mouse.move(900, 600)
  await mainTitle.hover()
  await shot(page, 'workspace-hover')

  await page.evaluate((id) => window.__store!.getState().setActiveWorktree(id), mainId)
  await page.mouse.move(900, 600)
  await shot(page, 'workspace-open')

  await setSettings(page, { theme: 'light' })
  await goHome(page)
  await shot(page, 'light-home')
  await setSettings(page, { theme: 'dark' })

  for (const style of ['classic', 'v1'] as const) {
    await setSettings(page, cardStyle(style))
    await goHome(page)
    await shot(page, 'home', `${style}-`)
    await mainTitle.hover()
    await shot(page, 'workspace-hover', `${style}-`)
  }
  await setSettings(page, cardStyle('v2'))

  await page.evaluate(() => window.__store!.getState().openSettingsPage())
  await page
    .getByText(/^(Experimental|实验性)$/)
    .last()
    .click({ force: true, timeout: 8000 })
    .catch(() => undefined)
  await page.mouse.move(900, 600)
  await shot(page, 'settings-experimental')
  notes.push(
    `experimental rail toggles: ${await page.getByText(/^(App rail|Activity Center|竖栏|活动中心)$/).count()}`
  )
  fs.writeFileSync(path.join(SHOT_DIR, 'notes.txt'), `${notes.join('\n')}\n`)
})
