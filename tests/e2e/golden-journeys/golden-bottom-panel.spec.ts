import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, test, type Page } from '@stablyai/playwright-test'
import {
  attachRepoAndOpenTerminal,
  createRestartSession
} from '../desktop/electron-fixtures/orca-restart'
import {
  ensureTerminalVisible,
  waitForActiveWorktree,
  waitForSessionReady
} from '../desktop/renderer-probes/store'
import { waitForActivePanePtyId } from '../terminal/input/terminal'
import { nodeTerminalCommand } from '../terminal/input/terminal-node-command'
import { getTerminalContentForPtyId } from '../terminal/lifecycle/terminal-pty-readiness'
import { execInTerminal, sendToTerminal } from '../terminal/layout/terminal-pane-operations'
import { createSeededTestRepo } from '../workspaces/repository-fixtures/seeded-test-repo'
import { cleanupTestRepository } from '../global-teardown'

const TICKER = `const fs = require('node:fs')
const out = process.argv[2]
fs.writeFileSync(out + '.cwd', process.cwd())
let i = 0
setInterval(() => {
  i += 1
  fs.writeFileSync(out + '.tmp', String(i))
  fs.renameSync(out + '.tmp', out)
  process.stdout.write('tick-' + i + '\\n')
}, 200)
`

type PanelView = {
  state: string | null
  panelHeight: number
  dockHeight: number
  ratio: number | null
}

function readPanel(page: Page): Promise<PanelView> {
  return page.evaluate(() => {
    const panel = document.querySelector<HTMLElement>('[data-passero-bottom-panel]')
    const dock = document.querySelector<HTMLElement>('[data-passero-bottom-dock]')
    const state = window.__store!.getState()
    const layout = state.activeWorktreeId ? state.layoutByWorktree[state.activeWorktreeId] : null
    return {
      state: panel?.getAttribute('data-passero-bottom-panel') ?? null,
      panelHeight: panel?.getBoundingClientRect().height ?? 0,
      dockHeight: dock?.getBoundingClientRect().height ?? 0,
      ratio: layout?.type === 'split' ? (layout.ratio ?? 0.5) : null
    }
  })
}

/** The PTY of the terminal the open panel shows, once main has handed its tab back. */
function panelPtyId(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const groupId = document
      .querySelector('[data-passero-bottom-panel=""] [data-tab-group-strip-id]')
      ?.getAttribute('data-tab-group-strip-id')
    const state = window.__store!.getState()
    const worktreeId = state.activeWorktreeId
    if (!groupId || !worktreeId) {
      return null
    }
    const group = state.groupsByWorktree[worktreeId]?.find((entry) => entry.id === groupId)
    const tab = state.unifiedTabsByWorktree[worktreeId]?.find(
      (entry) => entry.id === group?.activeTabId && entry.contentType === 'terminal'
    )
    const manager = tab ? window.__paneManagers?.get(tab.entityId) : undefined
    return (
      (manager?.getActivePane?.() ?? manager?.getPanes?.()[0])?.container?.dataset?.ptyId ?? null
    )
  })
}

function readCount(file: string): number {
  return fs.existsSync(file) ? Number(fs.readFileSync(file, 'utf8')) || 0 : 0
}

test('bottom panel opens with Ctrl+`, keeps its program running while closed, and keeps its height across a restart @golden', async (// oxlint-disable-next-line no-empty-pattern -- Owns its app launches through a restart session.
{}, testInfo) => {
  // Launches the app twice, with a program running in the panel between the launches.
  test.setTimeout(180_000)
  const T = { timeout: 30_000 }
  const repoPath = createSeededTestRepo({ publishPath: false })
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'passero-bottom-panel-e2e-'))
  const ticker = path.join(scratch, 'ticker.cjs')
  const counter = path.join(scratch, 'count')
  fs.writeFileSync(ticker, TICKER)
  const session = createRestartSession(testInfo)
  let currentApp: Awaited<ReturnType<typeof session.launch>>['app'] | undefined
  try {
    const first = await session.launch()
    currentApp = first.app
    const page = first.page
    await waitForSessionReady(page)
    await attachRepoAndOpenTerminal(page, repoPath)
    await waitForActiveWorktree(page)
    await ensureTerminalVisible(page)

    const mainPtyId = await waitForActivePanePtyId(page, 30_000)
    await page.keyboard.press('Control+Backquote')
    await expect.poll(async () => (await readPanel(page)).state, T).toBe('')
    expect((await readPanel(page)).panelHeight).toBeGreaterThan(50)
    await expect.poll(() => panelPtyId(page), T).not.toBeNull()
    const ptyId = (await panelPtyId(page))!
    expect(ptyId).not.toBe(mainPtyId)
    await execInTerminal(page, ptyId, nodeTerminalCommand([ticker, counter]))
    await expect.poll(() => readCount(counter), T).toBeGreaterThan(0)
    expect(fs.realpathSync(fs.readFileSync(`${counter}.cwd`, 'utf8'))).toBe(
      fs.realpathSync(repoPath)
    )

    await page.keyboard.press('Control+Backquote')
    await expect.poll(async () => (await readPanel(page)).state, T).toBe('closed')
    expect((await readPanel(page)).panelHeight).toBe(0)
    const countWhenClosed = readCount(counter)
    await expect.poll(() => readCount(counter), T).toBeGreaterThan(countWhenClosed + 5)

    await page.keyboard.press('Control+Backquote')
    await expect.poll(async () => (await readPanel(page)).state, T).toBe('')
    const countWhenReopened = readCount(counter)
    expect(countWhenReopened).toBeGreaterThan(countWhenClosed + 5)
    expect(await panelPtyId(page)).toBe(ptyId)
    await expect
      .poll(async () => {
        const ticks = [
          ...(await getTerminalContentForPtyId(page, ptyId, 4000)).matchAll(/tick-(\d+)/g)
        ]
        return Number(ticks.at(-1)?.[1] ?? 0)
      }, T)
      .toBeGreaterThanOrEqual(countWhenReopened)
    await sendToTerminal(page, ptyId, '\x03')

    const before = await readPanel(page)
    const seam = await page.evaluate(() => {
      const handle = document.querySelector(
        '[data-passero-bottom-panel=""]'
      )?.previousElementSibling
      const box = handle?.getBoundingClientRect()
      return box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : null
    })
    expect(seam).not.toBeNull()
    await page.mouse.move(seam!.x, seam!.y)
    await page.mouse.down()
    await page.mouse.move(seam!.x, seam!.y - 60, { steps: 4 })
    await page.mouse.move(seam!.x, seam!.y - 120, { steps: 4 })
    await page.mouse.up()
    await expect
      .poll(async () => (await readPanel(page)).ratio, T)
      .toBeLessThan(before.ratio! - 0.05)
    const dragged = await readPanel(page)

    await session.close(first.app)
    currentApp = undefined
    const second = await session.launch()
    currentApp = second.app
    await waitForSessionReady(second.page)
    await waitForActiveWorktree(second.page)
    await expect.poll(async () => (await readPanel(second.page)).state, T).toBe('')
    const restored = await readPanel(second.page)
    expect(restored.ratio).toBeCloseTo(dragged.ratio!, 3)
    expect(restored.panelHeight / restored.dockHeight).toBeCloseTo(
      dragged.panelHeight / dragged.dockHeight,
      1
    )
  } finally {
    await session.dispose(currentApp)
    cleanupTestRepository(repoPath)
    fs.rmSync(scratch, { recursive: true, force: true })
  }
})
