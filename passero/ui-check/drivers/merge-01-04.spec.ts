// UI check driver merge-01-04: shoots the sidebar, sessions and greeting together states into SHOT_DIR (run by ../shoot.sh).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from '../../../tests/e2e/desktop/electron-fixtures/orca-app'
import { waitForActiveWorktree } from '../../../tests/e2e/desktop/renderer-probes/store'
import { HIST, type Hist } from './history-fixture'
import { capture } from './capture'

const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'shotsmerge')
const notes: string[] = []

// claude and codex on PATH never start a real CLI.
const stubDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-shots-merge-bin-'))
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

const jsonl = (records: unknown[]): string =>
  `${records.map((r) => JSON.stringify(r)).join('\n')}\n`

function writeClaude(home: string, h: Hist, cwd: string, at: number): void {
  const id = randomUUID()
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
      uuid: randomUUID(),
      timestamp: ts,
      cwd,
      gitBranch: 'main',
      message: { role: 'user', content: i === 0 ? h.t : '继续' }
    })
    records.push({
      type: 'assistant',
      sessionId: id,
      uuid: randomUUID(),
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
  const id = randomUUID()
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

async function away(page: Page): Promise<void> {
  await page.mouse.move(1300, 860)
}

async function shot(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(800)
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  await capture(page, { path: path.join(SHOT_DIR, `passero-${name}.png`) })
}

async function dismissPrompts(page: Page): Promise<void> {
  await page.evaluate(() => {
    const s = window.__store!.getState() as unknown as Record<string, unknown>
    const dismiss = s.dismissSetupScriptPrompt as ((id: string) => void) | undefined
    for (const repo of (s.repos as { id: string }[]) ?? []) {
      dismiss?.(repo.id)
    }
  })
  await page
    .getByRole('button', { name: /^(不用了|No thanks)$/ })
    .click({ timeout: 2000 })
    .catch(() => undefined)
}

const state = (page: Page) =>
  page.evaluate(() => {
    const s = window.__store!.getState()
    return { active: s.activeWorktreeId, view: s.activeView }
  })

function newChatPage(page: Page) {
  return page.locator('.max-w-\\[720px\\]').last()
}

async function chips(page: Page): Promise<string> {
  return (await newChatPage(page).locator('button').allInnerTexts())
    .map((t) => t.trim())
    .filter(Boolean)
    .join(' | ')
}

async function activate(page: Page, id: string): Promise<void> {
  await page.locator(`[role="option"][data-worktree-id="${id}"]`).first().click()
  await page.waitForTimeout(1200)
}

test('ui shots merge 01-04', async ({ orcaPage: page, electronApp }) => {
  test.setTimeout(360_000)
  await sizeWindow(electronApp)
  await page.evaluate(() => localStorage.setItem('orca.workspaceBoardMovedHintSeen.v1', 'true'))
  await page.reload()
  await waitForActiveWorktree(page)
  await page.evaluate(async () => {
    await window.__store!.getState().updateSettings({ uiLanguage: 'zh', theme: 'dark' })
  })
  await dismissPrompts(page)

  const home = await electronApp.evaluate(({ app }) => app.getPath('home'))
  const wts = await page.evaluate(() => {
    const s = window.__store!.getState()
    const repo = s.repos[0]
    return [...(s.worktreesByRepo[repo.id] ?? [])]
      .sort((a, b) => (a.isMainWorktree === b.isMainWorktree ? 0 : a.isMainWorktree ? -1 : 1))
      .map((w) => ({ id: w.id, path: w.path, name: w.displayName }))
  })
  notes.push(`workspaces: ${wts.map((w) => w.name).join(', ')}`)
  const elsewhere = path.join(home, 'code', 'passero')
  fs.mkdirSync(elsewhere, { recursive: true })
  const now = Date.now()
  for (const h of HIST) {
    const cwd =
      h.where === 'elsewhere' ? elsewhere : h.where === 'archived' ? wts[1].path : wts[0].path
    const at = now - h.agoMin * 60_000 - 20_000
    if (h.ag === 'claude') {
      writeClaude(home, h, cwd, at)
    } else {
      writeCodex(home, h, cwd, at)
    }
  }
  await page.evaluate(async (id) => {
    await window.__store!.getState().updateWorktreeMeta(id, { isArchived: true })
  }, wts[1].id)
  // The fake transcripts carry past mtimes, so the scan cache needs one forced rescan.
  const sessionsPage = page.locator('[data-passero-sessions-page]')
  await expect
    .poll(
      async () => {
        await page.evaluate(() => window.__store!.getState().setActiveView('sessions'))
        return sessionsPage.isVisible()
      },
      { timeout: 30_000 }
    )
    .toBe(true)
  await sessionsPage
    .getByRole('button', { name: /^(刷新会话历史|Refresh Session History)$/ })
    .click()
  await expect(sessionsPage.getByText('代码审查：启动重试')).toBeVisible({ timeout: 60_000 })
  await page.evaluate(() => window.__store!.getState().setActiveView('terminal'))
  await page.reload()
  await page.waitForTimeout(3000)
  await dismissPrompts(page)
  await page.evaluate(() => window.__store!.getState().setRightSidebarOpen(false))
  const sidebar = page.locator('#workspace-list-region')

  // 1. Greeting page with the new sidebar: no workspace selected.
  await page.evaluate(() => window.__store!.getState().setActiveWorktree(null))
  await expect(sidebar.getByText('Passero UI设计优化方向')).toBeVisible({ timeout: 60_000 })
  await expect(newChatPage(page)).toBeVisible()
  await away(page)
  await shot(page, 'home')
  notes.push(`home chips: ${await chips(page)}`)

  // 2. Hover on the project row: ⋯ and New chat appear.
  const projectRow = page.locator('[data-repo-header-id]').first()
  await projectRow.hover()
  await shot(page, 'project-hover')

  // 3. From inside a workspace, the sidebar's New session opens the greeting page.
  await activate(page, wts[0].id)
  await away(page)
  await shot(page, 'workspace-open')
  notes.push(`workspace open: ${JSON.stringify(await state(page))}`)
  await page
    .getByRole('button', { name: /^新会话/ })
    .first()
    .click()
  await expect(newChatPage(page)).toBeVisible()
  await away(page)
  await shot(page, 'new-session')
  notes.push(
    `sidebar New session: ${JSON.stringify(await state(page))} chips: ${await chips(page)}`
  )

  // Project row New chat and workspace row New chat land on the same page, preselected.
  await activate(page, wts[0].id)
  await projectRow.hover()
  await projectRow.getByRole('button', { name: /^新对话$/ }).click()
  await expect(newChatPage(page)).toBeVisible()
  notes.push(
    `project row New chat: ${JSON.stringify(await state(page))} chips: ${await chips(page)}`
  )
  await projectRow.hover()
  await projectRow.getByRole('button', { name: /项目操作|Project actions for/ }).click()
  await page.waitForTimeout(600)
  notes.push(`project ⋯ menu: ${(await page.getByRole('menuitem').allInnerTexts()).join(' | ')}`)
  await shot(page, 'project-menu')
  await page.getByRole('menuitem', { name: /^新对话/ }).click()
  await page.waitForTimeout(600)
  notes.push(`project ⋯ New chat: ${JSON.stringify(await state(page))}`)
  await projectRow.click({ button: 'right' })
  await page.waitForTimeout(600)
  notes.push(
    `project right-click menu: ${(await page.getByRole('menuitem').allInnerTexts()).join(' | ')}`
  )
  await page.keyboard.press('Escape')
  const card = page.locator(`[role="option"][data-worktree-id="${wts[0].id}"]`).first()
  await card.hover()
  await card.locator('[data-passero-workspace-new-chat]').click()
  await expect(newChatPage(page)).toBeVisible()
  notes.push(
    `workspace row New chat: ${JSON.stringify(await state(page))} chips: ${await chips(page)}`
  )

  // 4. All sessions page from View all, and its New session button.
  await activate(page, wts[0].id)
  await sidebar.getByRole('button', { name: /^(查看全部|View all)$/ }).click()
  await expect(sessionsPage.getByText('代码审查：启动重试')).toBeVisible({ timeout: 30_000 })
  await page.mouse.move(1300, 120)
  await shot(page, 'all-sessions')
  await sessionsPage.getByRole('button', { name: /^新会话/ }).click()
  await expect(newChatPage(page)).toBeVisible()
  notes.push(`All sessions New session: ${JSON.stringify(await state(page))}`)

  // 5. Close every tab of the main workspace: it stays selected and shows the greeting page.
  await activate(page, wts[0].id)
  const tabCount = () =>
    page.evaluate(
      (id) => (window.__store!.getState().unifiedTabsByWorktree[id] ?? []).length,
      wts[0].id
    )
  for (let i = 0; i < 8 && (await tabCount()) > 0; i++) {
    await page.locator('[data-testid="sortable-tab"]').first().click()
    await page.keyboard.press('ControlOrMeta+W')
    await page.waitForTimeout(700)
    const stop = page.getByRole('button', { name: '停止并关闭' })
    if (await stop.isVisible().catch(() => false)) {
      await stop.click()
      await page.waitForTimeout(700)
    }
    notes.push(`close ${i}: tabs=${await tabCount()} ${JSON.stringify(await state(page))}`)
  }
  await page.waitForTimeout(1500)
  notes.push(
    `settled: tabs=${await tabCount()} ${JSON.stringify(await state(page))} greeting=${await newChatPage(page).count()}`
  )
  fs.writeFileSync(path.join(SHOT_DIR, 'notes.txt'), `${notes.join('\n')}\n`)
  await shot(page, 'tabs-closed-raw')
  notes.push(
    `model: ${await page.evaluate((id) => {
      const s = window.__store!.getState()
      return JSON.stringify({
        groups: s.groupsByWorktree[id] ?? null,
        layout: s.layoutByWorktree[id] ?? null,
        activeGroup: s.activeGroupIdByWorktree[id] ?? null
      })
    }, wts[0].id)}`
  )
  if (process.env.PROBE_ROOT_GROUP) {
    await page.evaluate((id) => window.__store!.getState().ensureWorktreeRootGroup(id), wts[0].id)
    await page.waitForTimeout(1500)
    notes.push(`after ensureWorktreeRootGroup: greeting=${await newChatPage(page).count()}`)
  }
  fs.writeFileSync(path.join(SHOT_DIR, 'notes.txt'), `${notes.join('\n')}\n`)
  await expect(newChatPage(page)).toBeVisible()
  await away(page)
  await shot(page, 'tabs-closed')
  notes.push(
    `after closing all tabs: ${JSON.stringify(await state(page))} tabs=${await tabCount()} chips: ${await chips(page)}`
  )
  fs.writeFileSync(path.join(SHOT_DIR, 'notes.txt'), `${notes.join('\n')}\n`)
})
