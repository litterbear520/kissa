// UI check driver 03: shoots the Recent and All sessions states into SHOT_DIR (run by ../shoot.sh).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from './fixture'
import { waitForActiveWorktree } from '../../../tests/e2e/desktop/renderer-probes/store'
import { fixedUuid, HIST, type Hist } from './history-fixture'
import { capture } from './capture'

const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'shots03')
const PREFIX = process.env.SHOT_PREFIX ?? 'passero'

// claude and codex on PATH only record that a resume ran; the real CLIs never start.
const stubDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-shots-03-bin-'))
const resumeLog = path.join(stubDir, 'resumed.log')
for (const name of ['claude', 'codex']) {
  fs.writeFileSync(
    path.join(stubDir, name),
    `#!/bin/sh\necho "${name} $*" >> "${resumeLog}"\necho "${name} stub: $*"\nsleep 600\n`,
    { mode: 0o755 }
  )
}

test.use({
  launchEnv: { PATH: [stubDir, process.env.PATH ?? ''].join(path.delimiter) },
  orcaAppExtraArgs: ['--force-color-profile=srgb', '--force-device-scale-factor=1'],
  screenshot: 'off',
  trace: 'off'
})

const jsonl = (records: unknown[]): string =>
  `${records.map((r) => JSON.stringify(r)).join('\n')}\n`

function writeClaude(home: string, h: Hist, cwd: string, at: number): void {
  const id = fixedUuid()
  const dir = path.join(home, '.claude', 'projects', cwd.replace(/[^a-zA-Z0-9]/g, '-'))
  fs.mkdirSync(dir, { recursive: true })
  const records: unknown[] = []
  const pairs = Math.max(1, Math.floor(h.n / 2))
  for (let i = 0; i < pairs; i++) {
    const ts = new Date(at - (pairs - i) * 1000).toISOString()
    const last = i === pairs - 1
    records.push({
      type: 'user',
      sessionId: id,
      uuid: fixedUuid(),
      timestamp: ts,
      cwd,
      gitBranch: 'main',
      message: { role: 'user', content: i === 0 ? h.t : '继续' }
    })
    records.push({
      type: 'assistant',
      sessionId: id,
      uuid: fixedUuid(),
      timestamp: ts,
      cwd,
      message: {
        role: 'assistant',
        model: h.model,
        content: [{ type: 'text', text: last ? h.last : '好的。' }],
        usage: { input_tokens: 100, output_tokens: 40 }
      }
    })
  }
  records.push({ type: 'ai-title', sessionId: id, aiTitle: h.t })
  const file = path.join(dir, `${id}.jsonl`)
  fs.writeFileSync(file, jsonl(records))
  for (let s = 0; s < h.sub; s++) {
    const subDir = path.join(dir, id, 'subagents')
    fs.mkdirSync(subDir, { recursive: true })
    const subFile = path.join(subDir, `agent-${s}.jsonl`)
    fs.writeFileSync(
      subFile,
      jsonl([
        {
          type: 'user',
          sessionId: id,
          isSidechain: true,
          timestamp: new Date(at - 2000).toISOString(),
          cwd,
          message: { role: 'user', content: '子任务' }
        }
      ])
    )
    fs.utimesSync(subFile, new Date(at), new Date(at))
  }
  fs.utimesSync(file, new Date(at), new Date(at))
}

function writeCodex(home: string, h: Hist, cwd: string, at: number): void {
  const d = new Date(at)
  const id = fixedUuid()
  const dir = path.join(
    home,
    '.codex',
    'sessions',
    String(d.getFullYear()),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0')
  )
  fs.mkdirSync(dir, { recursive: true })
  const stamp = d.toISOString().slice(0, 19).replace(/:/g, '-')
  const line = (type: string, payload: unknown, i: number) => ({
    timestamp: new Date(at - (h.n - i) * 1000).toISOString(),
    type,
    payload
  })
  const records: unknown[] = [
    line('session_meta', { id, cwd, timestamp: d.toISOString() }, 0),
    line('turn_context', { cwd, model: h.model }, 0)
  ]
  for (let i = 0; i < h.n; i++) {
    const user = i % 2 === 0
    const text = i === 0 ? h.t : i === h.n - 1 ? h.last : user ? '继续' : '好的。'
    records.push(
      line(
        'response_item',
        {
          type: 'message',
          role: user ? 'user' : 'assistant',
          content: [{ type: user ? 'input_text' : 'output_text', text }]
        },
        i
      )
    )
    if (user) {
      records.push(line('event_msg', { type: 'user_message', message: text }, i))
    }
  }
  const file = path.join(dir, `rollout-${stamp}-${id}.jsonl`)
  fs.writeFileSync(file, jsonl(records))
  fs.utimesSync(file, d, d)
}

async function sizeWindow(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    for (const w of BrowserWindow.getAllWindows()) {
      w.setContentSize(1440, 900)
    }
  })
}

async function shot(
  page: Page,
  name: string,
  clip?: { x: number; y: number; width: number; height: number }
): Promise<void> {
  await page.waitForTimeout(800)
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  await capture(page, {
    path: path.join(SHOT_DIR, `${PREFIX}-${name}.png`),
    ...(clip ? { clip } : {})
  })
}

async function setTheme(page: Page, theme: 'dark' | 'light'): Promise<void> {
  await page.evaluate(async (t) => {
    await window.__store!.getState().updateSettings({ theme: t, uiLanguage: 'zh' })
  }, theme)
  await page.waitForTimeout(400)
}

test('ui shots 03', async ({ orcaPage: page, electronApp }) => {
  test.setTimeout(300_000)
  await sizeWindow(electronApp)
  await page.evaluate(() => localStorage.setItem('orca.workspaceBoardMovedHintSeen.v1', 'true'))
  await page.reload()
  await waitForActiveWorktree(page)
  await setTheme(page, 'dark')
  await page.evaluate(async () => {
    await window
      .__store!.getState()
      .updateSettings({ experimentalNewWorktreeCardStyle: true, experimentalWorktreeCardV2: true })
  })
  const decline = page.getByRole('button', { name: /^(不用了|No thanks)$/ })
  await decline.click({ timeout: 8000 }).catch(() => undefined)

  const home = await electronApp.evaluate(({ app }) => app.getPath('home'))
  const wts = await page.evaluate(() => {
    const s = window.__store!.getState()
    const repo = s.repos[0]
    return [...(s.worktreesByRepo[repo.id] ?? [])]
      .sort((a, b) => (a.isMainWorktree === b.isMainWorktree ? 0 : a.isMainWorktree ? -1 : 1))
      .map((w) => ({ id: w.id, path: w.path }))
  })
  const elsewhere = path.join(home, 'code', 'passero')
  fs.mkdirSync(elsewhere, { recursive: true })
  const now = Date.now()
  for (const h of HIST) {
    const cwd = h.where === 'main' ? wts[0].path : h.where === 'archived' ? wts[1].path : elsewhere
    const at = now - h.agoMin * 60_000 - 20_000
    if (h.ag === 'claude') {
      writeClaude(home, h, cwd, at)
    } else {
      writeCodex(home, h, cwd, at)
    }
  }
  // The archived sessions' workspace (e2e-secondary) is archived, as in the prototype.
  await page.evaluate(async (id) => {
    await window.__store!.getState().updateWorktreeMeta(id, { isArchived: true })
  }, wts[1].id)
  await page.evaluate(() => window.__store!.getState().setActiveWorktree(null))
  await page.reload()
  await page.waitForTimeout(3000)
  await decline.click({ timeout: 3000 }).catch(() => undefined)
  await page.evaluate(() => window.__store!.getState().setActiveWorktree(null))

  await page.evaluate(() => {
    const s = window.__store!.getState()
    const dismiss: ((id: string) => void) | undefined = s.dismissSetupScriptPrompt
    for (const repo of s.repos ?? []) {
      dismiss?.(repo.id)
    }
  })
  const sidebar = page.locator('#workspace-list-region')
  // The fake transcripts carry past mtimes, so the host's scan cache needs one forced rescan.
  await page.evaluate(() => window.__store!.getState().setActiveView('sessions'))
  await page
    .locator('[data-passero-sessions-page]')
    .getByRole('button', { name: /^(刷新会话历史|Refresh Session History)$/ })
    .click()
  await expect(
    page.locator('[data-passero-sessions-page]').getByText('代码审查：启动重试')
  ).toBeVisible({ timeout: 60_000 })
  await page.evaluate(() => window.__store!.getState().setActiveView('terminal'))
  await page.reload()
  await page.waitForTimeout(3000)
  await page.evaluate(() => {
    const s = window.__store!.getState()
    const dismiss: ((id: string) => void) | undefined = s.dismissSetupScriptPrompt
    for (const repo of s.repos ?? []) {
      dismiss?.(repo.id)
    }
  })
  await page.evaluate(() => window.__store!.getState().setActiveWorktree(null))
  await expect(sidebar.getByText('Passero UI设计优化方向')).toBeVisible({ timeout: 60_000 })
  await page.mouse.move(900, 600)
  await shot(page, 'recent')
  const box = (await sidebar.boundingBox())!
  await shot(page, 'recent-zoom', {
    x: box.x,
    y: box.y + box.height - 330,
    width: box.width,
    height: 330
  })

  // Open the page from inside the main workspace, as a user would.
  await page.evaluate((id) => window.__store!.getState().setActiveWorktree(id), wts[0].id)
  await page.waitForTimeout(800)
  await sidebar.getByRole('button', { name: /^(查看全部|View all)$/ }).click()
  const pageRoot = page.locator('[data-passero-sessions-page]')
  await expect(pageRoot).toBeVisible()
  // The first open lists every session without touching the scope.
  await expect(pageRoot.getByRole('radio', { name: /^(全部|All)$/ })).toHaveAttribute(
    'data-state',
    'on',
    { timeout: 10_000 }
  )
  await expect(pageRoot.getByText('代码审查：启动重试')).toBeVisible({ timeout: 30_000 })
  await page.mouse.move(1300, 120)
  await shot(page, 'history')
  await pageRoot.getByText('修复会话重启：失败时自动重试').first().hover()
  await shot(page, 'history-hover')

  await pageRoot
    .getByRole('button', { name: /^Claude/ })
    .first()
    .click()
  await page.mouse.move(1300, 120)
  await shot(page, 'history-claude')
  await pageRoot.locator('[data-passero-sessions-agent]').first().click()

  await pageRoot.getByRole('textbox').fill('retry')
  await page.waitForTimeout(1500)
  await shot(page, 'history-search')
  await pageRoot.getByRole('textbox').fill('')

  await pageRoot.getByRole('radio', { name: /^(已归档|Archived)$/ }).click()
  await expect(pageRoot.getByText('Passero 图标定稿')).toBeVisible({ timeout: 15_000 })
  await shot(page, 'history-archived')
  await pageRoot.getByRole('radio', { name: /^(进行中|Active)$/ }).click()

  await pageRoot
    .getByRole('button', { name: /会话历史查看选项|view options/i })
    .first()
    .click()
  await shot(page, 'history-view-menu')
  // Grouping is still there: group by project, then back to no grouping.
  await page.getByRole('menuitemradio', { name: /^(项目|Project)$/ }).click()
  await page.keyboard.press('Escape')
  await page.mouse.move(1300, 120)
  await shot(page, 'history-grouped')
  await pageRoot
    .getByRole('button', { name: /会话历史查看选项|view options/i })
    .first()
    .click()
  await page.getByRole('menuitemradio', { name: /^(不分组|No grouping)$/ }).click()
  await page.keyboard.press('Escape')
  // The scan status that sat above the list shows from the refresh button.
  await pageRoot.getByRole('button', { name: /^(刷新会话历史|Refresh Session History)$/ }).hover()
  await page.waitForTimeout(900)
  await shot(page, 'history-scan-status')
  await page.mouse.move(1300, 120)
  // Expanded details from the row's details button.
  const firstRow = pageRoot.locator('[data-passero-session-row]').first()
  await firstRow.hover()
  await firstRow
    .getByRole('button', { name: /详情|details/i })
    .first()
    .click()
  await page.waitForTimeout(600)
  await shot(page, 'history-details')
  await firstRow
    .getByRole('button', { name: /详情|details/i })
    .first()
    .click()
  await page.mouse.move(1300, 120)
  // The ⋯ menu keeps every item, Resume included.
  await firstRow.hover()
  await firstRow.getByRole('button', { name: /^(更多会话操作|More Session Actions)$/ }).click()
  await page.waitForTimeout(600)
  await shot(page, 'history-more-menu')
  fs.writeFileSync(
    path.join(SHOT_DIR, 'more-menu-items.txt'),
    (await page.getByRole('menuitem').allInnerTexts()).join('\n')
  )
  await page.keyboard.press('Escape')
  await page.mouse.move(1300, 120)
  // Escape hands focus back to the ⋯ button, whose tooltip then shows or not depending on timing.
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
  })

  await setTheme(page, 'light')
  await shot(page, 'history-light')
  await setTheme(page, 'dark')

  // `/resume` in a chat still opens the Session History dialog.
  await page.evaluate((id) => {
    window.__store!.getState().openModal('agent-session-history', {
      worktreeId: id,
      chatTabId: 'shot-chat',
      initialQuery: ''
    })
  }, wts[0].id)
  await page.waitForTimeout(2500)
  await shot(page, 'resume-dialog')
  await page.keyboard.press('Escape')
  await page.evaluate(() => window.__store!.getState().setActiveView('sessions'))

  // A click on a page row resumes the session in a terminal tab.
  const before = fs.existsSync(resumeLog) ? fs.readFileSync(resumeLog, 'utf8') : ''
  await pageRoot.getByText('代码审查：启动重试').first().click()
  await expect
    .poll(() => page.evaluate(() => window.__store!.getState().activeView), { timeout: 15_000 })
    .toBe('terminal')
  await expect
    .poll(() => (fs.existsSync(resumeLog) ? fs.readFileSync(resumeLog, 'utf8') : ''), {
      timeout: 30_000
    })
    .not.toBe(before)
  await shot(page, 'history-resumed')
  fs.writeFileSync(path.join(SHOT_DIR, 'resumed.log'), fs.readFileSync(resumeLog, 'utf8'))

  // A terminal some tool opens in the current workspace does not pull the page away.
  await sidebar.getByRole('button', { name: /^(查看全部|View all)$/ }).click()
  await expect(pageRoot).toBeVisible()
  await page.evaluate((id) => window.__store!.getState().createTab(id), wts[0].id)
  await page.waitForTimeout(2000)
  fs.writeFileSync(
    path.join(SHOT_DIR, 'background-terminal.txt'),
    String(await page.evaluate(() => window.__store!.getState().activeView))
  )
  await page.evaluate(() => window.__store!.getState().setActiveView('terminal'))

  // Opening a log from the page shows the workspace that holds it.
  await sidebar.getByRole('button', { name: /^(查看全部|View all)$/ }).click()
  await expect(pageRoot).toBeVisible()
  await pageRoot.getByText('自动整理笔记').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: /^(打开日志|Open Log)$/ }).click()
  await expect
    .poll(() => page.evaluate(() => window.__store!.getState().activeView), { timeout: 15_000 })
    .toBe('terminal')
  // The log's lines carry the seeding time; the shot is about where the log opens, so they are masked.
  await page.waitForTimeout(800)
  await capture(page, {
    path: path.join(SHOT_DIR, `${PREFIX}-open-log.png`),
    mask: [page.locator('.monaco-editor .view-lines')]
  })

  // A sub-agent's View Log inside the details shows the workspace with the log.
  await sidebar.getByRole('button', { name: /^(查看全部|View all)$/ }).click()
  const subRow = pageRoot.locator('[data-passero-session-row]').first()
  await subRow.hover()
  await subRow
    .getByRole('button', { name: /详情|details/i })
    .first()
    .click()
  await page.waitForTimeout(800)
  await subRow
    .locator(
      '[data-passero-session-row-details] button[title="查看日志"], [data-passero-session-row-details] button[title="View Log"]'
    )
    .first()
    .click()
  await expect
    .poll(() => page.evaluate(() => window.__store!.getState().activeView), { timeout: 15_000 })
    .toBe('terminal')
  fs.writeFileSync(path.join(SHOT_DIR, 'subagent-log.txt'), 'terminal')

  // Settings' Open button, clicked in the real Settings page, lands on the page with the search focused.
  await page.evaluate(() => {
    const s = window.__store!.getState()
    s.openSettingsPage()
  })
  await page
    .getByRole('button', { name: /^(智能体会话搜索|Agent Session Search)$/ })
    .first()
    .click()
  await page.waitForTimeout(800)
  const openRow = page.getByText(/^(打开全部会话|Open All sessions)$/).first()
  await openRow.scrollIntoViewIfNeeded()
  await shot(page, 'settings-row')
  await openRow
    .locator('xpath=ancestor::*[.//button][1]')
    .getByRole('button', { name: /^(打开|Open)$/ })
    .click()
  await page.waitForTimeout(1500)
  const settingsFlow = await page.evaluate(
    () =>
      `${window.__store!.getState().activeView} ${document.activeElement?.getAttribute('aria-label')}`
  )
  fs.writeFileSync(path.join(SHOT_DIR, 'settings-open-button.txt'), settingsFlow)
  await shot(page, 'settings-search')

  // A scope the user picks stays when they leave the page and come back.
  await pageRoot.getByRole('radio', { name: /^(工作区|Workspace)$/ }).click()
  await page.evaluate(() => window.__store!.getState().setActiveView('terminal'))
  await page.waitForTimeout(500)
  await sidebar.getByRole('button', { name: /^(查看全部|View all)$/ }).click()
  await page.waitForTimeout(800)
  fs.writeFileSync(
    path.join(SHOT_DIR, 'scope-kept.txt'),
    String(
      await pageRoot.getByRole('radio', { name: /^(工作区|Workspace)$/ }).getAttribute('data-state')
    )
  )
  await pageRoot.getByRole('radio', { name: /^(全部|All)$/ }).click()
  await page.evaluate(() => window.__store!.getState().setActiveView('terminal'))

  // From another full page (Tasks), a Recent row still opens into the workspace.
  await page.evaluate(() => window.__store!.getState().openTaskPage?.())
  await page.waitForTimeout(800)
  const fromTasksBefore = await page.evaluate(() => window.__store!.getState().activeView)
  await sidebar.getByRole('button', { name: '修复会话重启：失败时自动重试' }).click()
  await expect
    .poll(() => page.evaluate(() => window.__store!.getState().activeView), { timeout: 15_000 })
    .toBe('terminal')
  fs.writeFileSync(path.join(SHOT_DIR, 'recent-from-tasks.txt'), `${fromTasksBefore} -> terminal`)

  // A Recent row resumes too.
  const beforeRecent = fs.readFileSync(resumeLog, 'utf8')
  await sidebar
    .getByRole('button', { name: '自动整理笔记' })
    .click()
    .catch(async () => {
      await sidebar.locator('[data-passero-recent-row]').nth(1).click()
    })
  await expect
    .poll(() => fs.readFileSync(resumeLog, 'utf8'), { timeout: 30_000 })
    .not.toBe(beforeRecent)
  fs.writeFileSync(path.join(SHOT_DIR, 'resumed.log'), fs.readFileSync(resumeLog, 'utf8'))

  // Right sidebar: no Agents tab; a saved vault tab lands on Files.
  await page.evaluate(() => {
    const s = window.__store!.getState()
    s.setRightSidebarTab('vault')
    s.setRightSidebarOpen(true)
  })
  await page.waitForTimeout(800)
  await shot(page, 'right-sidebar')
  const effective = await page.evaluate(() => window.__store!.getState().rightSidebarEffectiveTab)
  fs.writeFileSync(path.join(SHOT_DIR, 'effective-tab.txt'), String(effective))

  // Settings' session search opens the page with the search box focused.
  await page.evaluate(() => window.__store!.getState().showAiVaultSearch())
  await page.waitForTimeout(1500)
  const focused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))
  fs.writeFileSync(
    path.join(SHOT_DIR, 'settings-search-focus.txt'),
    `${await page.evaluate(() => window.__store!.getState().activeView)} ${focused}`
  )
  await shot(page, 'settings-search-tip')
})
