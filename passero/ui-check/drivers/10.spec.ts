// UI check driver 10: shoots the bottom terminal panel states into SHOT_DIR (run by ../shoot.sh).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { steadyApp, test } from './fixture'
import {
  ensureTerminalVisible,
  waitForActiveWorktree,
  waitForSessionReady
} from '../../../tests/e2e/desktop/renderer-probes/store'
import {
  attachRepoAndOpenTerminal,
  createRestartSession
} from '../../../tests/e2e/desktop/electron-fixtures/orca-restart'
import { TEST_REPO_PATH_FILE } from '../../../tests/e2e/global-setup'
import { claimNewWindow } from '../../../tests/e2e/golden-journeys/multi-window/multi-window-golden-steps'
import { findPageByWindowKey } from '../../../tests/e2e/golden-journeys/multi-window/multi-window-golden-assertions'
import { capture } from './capture'
import type { TabGroupLayoutNode } from '../../../src/shared/workspace-layout/tab-groups/tab-types'
import type { TerminalPaneLayoutNode } from '../../../src/shared/workspace-layout/terminal-tab-types'

// The workspace root while the bottom panel is open: the main area first, the panel second.
type PanelLayout = Extract<TabGroupLayoutNode, { type: 'split' }>

const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'ui-shots-10')
const PREFIX = process.env.SHOT_PREFIX ?? 'passero'

test.use({
  orcaAppExtraArgs: ['--force-color-profile=srgb'],
  screenshot: 'off',
  trace: 'off'
})

function note(line: string): void {
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  fs.appendFileSync(path.join(SHOT_DIR, 'notes.txt'), `${line}\n`)
}

async function sizeWindow(app: ElectronApplication, w = 1440, h = 900): Promise<void> {
  await app.evaluate(
    ({ BrowserWindow }, size) => {
      for (const win of BrowserWindow.getAllWindows()) {
        win.setContentSize(size.w, size.h)
      }
    },
    { w, h }
  )
}

async function shot(page: Page, name: string): Promise<void> {
  await page.mouse.move(700, 300)
  await page.waitForTimeout(700)
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  await capture(page, { path: path.join(SHOT_DIR, `${PREFIX}-${name}.png`), scale: 'css' })
}

const crop = async (
  page: Page,
  name: string,
  clip: { x: number; y: number; width: number; height: number }
): Promise<void> => {
  await capture(page, { path: path.join(SHOT_DIR, `${PREFIX}-${name}.png`), scale: 'css', clip })
}

async function setTheme(page: Page, theme: 'dark' | 'light'): Promise<void> {
  await page.evaluate(async (t) => {
    await window.__store!.getState().updateSettings({ theme: t })
  }, theme)
  await page.waitForTimeout(400)
}

async function toggle(page: Page): Promise<void> {
  await page.keyboard.press('Control+Backquote')
  await page.waitForTimeout(1500)
}

// The workspace layout, the panel record and what the panel shows.
const state = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const s = window.__store!.getState()
    const id = s.activeWorktreeId!
    const layout = s.layoutByWorktree[id]
    const describe = (n: TabGroupLayoutNode): string =>
      n.type === 'leaf'
        ? `leaf(${(s.unifiedTabsByWorktree[id] ?? []).filter((t) => t.groupId === n.groupId).length} tabs)`
        : `${n.direction}[${describe(n.first)}, ${describe(n.second)}]@${(n.ratio ?? 0.5).toFixed(3)}`
    const panel = document.querySelector('[data-passero-bottom-panel=""]')
    const r = panel?.getBoundingClientRect()
    let saved = 'none'
    try {
      saved = `${localStorage.getItem('passero.bottomPanel.panels')} ratio=${localStorage.getItem('passero.bottomPanel.ratio')}`
    } catch {}
    const active = document.activeElement
    const focusInPanelTerminal = (() => {
      const host = active?.closest('[data-terminal-overlay-tab-id]')
      return host ? host.getAttribute('data-terminal-overlay-tab-id') : 'none'
    })()
    return `layout=${layout ? describe(layout) : 'none'} panel=${r ? `y=${Math.round(r.y)} h=${Math.round(r.height)}` : 'hidden'} activeGroupInPanel=${Boolean(panel && s.activeGroupIdByWorktree[id] && panel.querySelector(`[data-tab-group-body-id="${s.activeGroupIdByWorktree[id]}"]`))} focusTerminalHost=${focusInPanelTerminal} saved=${saved}`
  })

const buttonsIn = (page: Page, selector: string): Promise<string> =>
  page.evaluate((sel) => {
    return [...document.querySelectorAll(sel)]
      .flatMap((root) => [...root.querySelectorAll<HTMLElement>('button,[role="button"]')])
      .filter((el) => el.checkVisibility?.() !== false && el.getBoundingClientRect().width > 0)
      .map((el) => {
        const r = el.getBoundingClientRect()
        const label = el.getAttribute('aria-label') ?? el.innerText.trim().replace(/\s+/g, ' ')
        return `${label}@${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`
      })
      .join(' | ')
  }, selector)

const topRight = (page: Page): Promise<string> =>
  page.evaluate(() =>
    [...document.querySelectorAll('button')]
      .filter((el) => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.y < 40 && r.x > 1000 && el.checkVisibility?.() !== false
      })
      .map((el) => {
        const r = el.getBoundingClientRect()
        const svg = el.querySelector('svg')?.getBoundingClientRect()
        return `${el.getAttribute('aria-label') ?? el.innerText.trim()}@${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}${svg ? ` icon ${Math.round(svg.width)}` : ''}${el.getAttribute('aria-pressed') === 'true' ? ' pressed' : ''}`
      })
      .join(' | ')
  )

// Panel terminals in the store: tab count and the active one's pane count.
const panelTerminals = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const s = window.__store!.getState()
    const id = s.activeWorktreeId!
    const layout = s.layoutByWorktree[id]
    if (!layout || layout.type !== 'split') {
      return 'no split'
    }
    const ids = (n: TabGroupLayoutNode): string[] =>
      n.type === 'leaf' ? [n.groupId] : [...ids(n.first), ...ids(n.second)]
    const groups = new Set(ids(layout.second))
    const tabs = (s.unifiedTabsByWorktree[id] ?? []).filter((t) => groups.has(t.groupId))
    const group = s.groupsByWorktree[id]?.find((g) => groups.has(g.id))
    const active = tabs.find((t) => t.id === group?.activeTabId)
    const panes = (n: TerminalPaneLayoutNode | null | undefined): number =>
      !n ? 0 : n.type === 'leaf' ? 1 : panes(n.first) + panes(n.second)
    const root = active ? s.terminalLayoutsByTabId[active.entityId]?.root : null
    return `tabs=${tabs.length} [${tabs.map((t) => t.title).join(', ')}] activePanes=${panes(root)}`
  })

// The typed loop shows in the shot, so its files live in one fixed folder rather than in SHOT_DIR.
const LOOP_DIR = path.join(os.tmpdir(), 'ui-check-10-loop')
fs.mkdirSync(LOOP_DIR, { recursive: true })
const counterFile = path.join(LOOP_DIR, 'counter.txt')
const readCounter = (): string => {
  try {
    return fs.readFileSync(counterFile, 'utf8').trim()
  } catch {
    return 'missing'
  }
}

test('ui shots 10', async ({ orcaPage: page, electronApp }) => {
  test.setTimeout(400_000)
  await sizeWindow(electronApp)
  await waitForActiveWorktree(page)
  await ensureTerminalVisible(page)
  await setTheme(page, 'dark')
  await page.waitForTimeout(1500)
  await shot(page, 'main')
  await crop(page, 'top-right', { x: 1040, y: 0, width: 400, height: 48 })
  note(`closed: ${await state(page)}`)
  await page.evaluate(() => {
    const s = window.__store!.getState()
    const layout = s.layoutByWorktree[s.activeWorktreeId!]!
    window.__singleBody = document.querySelector(
      `[data-tab-group-body-id="${layout.type === 'leaf' ? layout.groupId : undefined}"]`
    )
  })
  note(`closed, top-right: ${await topRight(page)}`)

  await toggle(page)
  await shot(page, 'open')
  note(`after Ctrl+\`: ${await state(page)}`)
  note(
    `single main group body kept after the first panel: ${await page.evaluate(() => document.contains(window.__singleBody))}`
  )
  note(`after Ctrl+\`, top-right: ${await topRight(page)}`)
  note(`panel buttons: ${await buttonsIn(page, '[data-passero-bottom-panel]')}`)
  note(`panel terminals: ${await panelTerminals(page)}`)
  await crop(page, 'open-panel', { x: 280, y: 520, width: 1160, height: 380 })

  // A program keeps running while the panel is closed; the terminal starts in the workspace folder.
  await page.keyboard.type(
    `pwd > '${path.join(LOOP_DIR, 'pwd.txt')}'; i=0; while true; do i=$((i+1)); echo $i > '${counterFile}'; sleep 0.2; done\n`
  )
  await page.waitForTimeout(1500)
  const workspacePath = await page.evaluate(() => {
    const s = window.__store!.getState()
    return (
      Object.values(s.worktreesByRepo ?? {})
        .flat()
        .find((w) => w.id === s.activeWorktreeId)?.path ?? 'unknown'
    )
  })
  note(
    `panel terminal pwd: ${fs.existsSync(path.join(LOOP_DIR, 'pwd.txt')) ? fs.readFileSync(path.join(LOOP_DIR, 'pwd.txt'), 'utf8').trim() : 'missing'}; workspace path: ${workspacePath}`
  )
  await shot(page, 'open-running')
  const before = readCounter()
  await page.getByRole('button', { name: /^(Close \(|关闭（)/ }).click({ force: true })
  await page.waitForTimeout(400)
  note(`after the panel's close button: ${await state(page)}`)
  await shot(page, 'closed-again')
  await page.waitForTimeout(2500)
  note(`counter while closed: ${before} -> ${readCounter()} (2.5 s later)`)
  await toggle(page)
  note(`reopened with Ctrl+\`: ${await state(page)}`)
  await page.waitForTimeout(1500)
  await shot(page, 'reopened')
  await page.keyboard.press('Control+C')
  await page.waitForTimeout(500)

  // Drag the seam up 150 px.
  const seam = await page.evaluate(() => {
    const panel = document.querySelector('[data-passero-bottom-panel=""]')
    const r = panel?.previousElementSibling?.getBoundingClientRect()
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null
  })
  note(`seam: ${JSON.stringify(seam)}`)
  if (seam) {
    await page.mouse.move(seam.x, seam.y)
    await page.mouse.down()
    await page.mouse.move(seam.x, seam.y - 75, { steps: 5 })
    await page.mouse.move(seam.x, seam.y - 150, { steps: 5 })
    await page.mouse.up()
    await page.waitForTimeout(1000)
  }
  note(`after dragging up 150 px: ${await state(page)}`)
  await shot(page, 'dragged')

  // A second terminal, then a split of it, then delete it.
  await page.getByRole('button', { name: /^(New terminal|新建终端)$/ }).click({ force: true })
  await page.waitForTimeout(2000)
  note(`after +: ${await panelTerminals(page)}`)
  await page.getByRole('button', { name: /^(Split|拆分)$/ }).click({ force: true })
  await page.waitForTimeout(2000)
  note(`after split: ${await panelTerminals(page)}`)
  await shot(page, 'two-terminals-split')
  await page.getByRole('button', { name: /^(Maximize|最大化)$/ }).click({ force: true })
  await page.waitForTimeout(1200)
  note(`maximized: ${await state(page)}`)
  note(`maximized, top-right: ${await topRight(page)}`)
  await shot(page, 'maximized')
  await crop(page, 'maximized-top-right', { x: 1040, y: 0, width: 400, height: 80 })
  await page.getByRole('button', { name: /^(Restore|还原)$/ }).click({ force: true })
  await page.waitForTimeout(1200)
  note(`restored: ${await state(page)}`)
  await page.getByRole('button', { name: /^(Delete terminal|删除终端)$/ }).click({ force: true })
  await page.waitForTimeout(1500)
  note(`after delete: ${await panelTerminals(page)}`)
  const dialog = await page.locator('[role="alertdialog"], [role="dialog"]').count()
  note(`dialogs after delete: ${dialog}`)
  if (dialog) {
    await shot(page, 'delete-confirm')
    await page.keyboard.press('Escape')
  }

  // Delete the panel's last terminal while maximized, then open a new panel: it takes the last dragged height, not maximized.
  await page.getByRole('button', { name: /^(Maximize|最大化)$/ }).click({ force: true })
  await page.waitForTimeout(800)
  await page.getByRole('button', { name: /^(Delete terminal|删除终端)$/ }).click({ force: true })
  await page.waitForTimeout(2000)
  note(`after deleting the last panel terminal while maximized: ${await state(page)}`)
  await toggle(page)
  await page.waitForTimeout(1500)
  note(`new panel after that: ${await state(page)}`)
  await shot(page, 'new-panel-after-delete')

  // Right sidebar open: the panel button stays on the tab strip.
  await page.evaluate(() => {
    const s = window.__store!.getState()
    s.setRightSidebarTab('explorer')
    s.setRightSidebarOpen(true)
  })
  await page.waitForTimeout(1200)
  await shot(page, 'sidebar-open')
  note(`sidebar open, top-right: ${await topRight(page)}`)
  await page.evaluate(() => window.__store!.getState().setRightSidebarOpen(false))
  await page.waitForTimeout(800)

  // The floating terminal still floats beside the panel.
  const floatingButton = page.getByRole('button', { name: /(Floating|浮动)/ }).first()
  note(
    `floating toggle buttons: ${await page.getByRole('button', { name: /(Floating|浮动)/ }).count()}`
  )
  await floatingButton.click({ force: true }).catch(() => {})
  await page.waitForTimeout(2500)
  await shot(page, 'with-floating')
  note(
    `floating panel shown: ${await page.evaluate(() => {
      const p = document.querySelector('[data-floating-terminal-panel]')
      return p
        ? `${p.getAttribute('aria-hidden')} ${JSON.stringify(p.getBoundingClientRect())}`
        : 'missing'
    })}`
  )
  await floatingButton.click({ force: true }).catch(() => {})
  await page.waitForTimeout(1000)

  await setTheme(page, 'light')
  await page.waitForTimeout(1500)
  await shot(page, 'light-open')
  await setTheme(page, 'dark')
  await page.waitForTimeout(800)

  // Seam color after the CSS change.
  note(
    `seam pixel probe: ${await page.evaluate(() => {
      const h = document.querySelector(
        '[data-passero-bottom-dock] > .panel-drag-handle .panel-drag-handle-band'
      )
      return h ? getComputedStyle(h, '::before').backgroundColor : 'missing'
    })}`
  )

  // Close the main area's last tab: the panel keeps an empty main area above it.
  await page.evaluate(() => {
    const s = window.__store!.getState()
    const id = s.activeWorktreeId!
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the panel is open here, so the root is the main area split from the panel
    const layout = s.layoutByWorktree[id] as PanelLayout
    const ids = (n: TabGroupLayoutNode): string[] =>
      n.type === 'leaf' ? [n.groupId] : [...ids(n.first), ...ids(n.second)]
    const main = new Set(ids(layout.first))
    for (const t of (s.unifiedTabsByWorktree[id] ?? []).filter((t) => main.has(t.groupId))) {
      if (t.contentType === 'terminal') {
        s.closeTab(t.entityId)
      }
    }
  })
  await page.waitForTimeout(2500)
  note(`main area emptied: ${await state(page)}`)
  await shot(page, 'main-emptied')
  await page.getByRole('button', { name: /^(Maximize|最大化)$/ }).click({ force: true })
  await page.waitForTimeout(1000)
  await shot(page, 'main-emptied-maximized')
  await page.getByRole('button', { name: /^(Restore|还原)$/ }).click({ force: true })
  await page.waitForTimeout(800)
  // A closed panel stays closed when the main area's last tab goes.
  await toggle(page)
  await page.evaluate(() => {
    const s = window.__store!.getState()
    const id = s.activeWorktreeId!
    const gid = s.groupsByWorktree[id]?.find((g) => g.tabOrder.length === 0)?.id
    if (gid) {
      s.createTab(id, gid, undefined, { activate: true })
    }
  })
  await page.waitForTimeout(2000)
  note(`closed panel, main has a terminal again: ${await state(page)}`)
  await page.evaluate(() => {
    const s = window.__store!.getState()
    const id = s.activeWorktreeId!
    const layout = s.layoutByWorktree[id]!
    const ids = (n: TabGroupLayoutNode): string[] =>
      n.type === 'leaf' ? [n.groupId] : [...ids(n.first), ...ids(n.second)]
    const main = new Set(layout.type === 'split' ? ids(layout.first) : [])
    for (const t of (s.unifiedTabsByWorktree[id] ?? []).filter((t) => main.has(t.groupId))) {
      if (t.contentType === 'terminal') {
        s.closeTab(t.entityId)
      }
    }
  })
  const samples: string[] = []
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(150)
    samples.push(
      await page.evaluate(() => {
        const visible = [...document.querySelectorAll('[data-terminal-overlay-tab-id]')].filter(
          (el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0
        ).length
        return String(visible)
      })
    )
  }
  note(
    `closed panel, main's last tab closed: visible terminal panes every 150 ms: ${samples.join(',')}`
  )
  await page.waitForTimeout(1500)
  note(`closed panel, main emptied: ${await state(page)}`)
  await shot(page, 'closed-main-emptied')
  await toggle(page)

  // Settings › Shortcuts lists the new chord.
  await page.evaluate(() => {
    const s = window.__store!.getState()
    s.openSettingsPage()
    s.openSettingsTarget({ pane: 'shortcuts', repoId: null })
  })
  await page.waitForTimeout(2000)
  await shot(page, 'settings')
  const row = page.getByText(/^(Toggle bottom panel|切换底部面板)$/)
  note(`settings page shortcut rows: ${await row.count()}`)
  if (await row.count()) {
    await row.first().scrollIntoViewIfNeeded()
    await page.waitForTimeout(500)
    await shot(page, 'settings-shortcut')
    note(
      `shortcut row text: ${await row.first().evaluate((el) => el.closest('[data-keybinding-row], li, tr, div')?.parentElement?.innerText.replace(/\s+/g, ' ').slice(0, 160))}`
    )
  }

  // A workspace popped out into its own window.
  await page.evaluate(() => window.__store!.getState().setActiveView('terminal'))
  const wtId = await page.evaluate(() => window.__store!.getState().activeWorktreeId!)
  const key = await claimNewWindow(page, { kind: 'workspace', hostId: 'local', workspaceKey: wtId })
  const ws = await findPageByWindowKey(electronApp, key)
  await ws.waitForLoadState('domcontentloaded')
  await waitForSessionReady(ws)
  await electronApp.evaluate(({ BrowserWindow }) => {
    for (const w of BrowserWindow.getAllWindows()) {
      w.setContentSize(1280, 800)
    }
  })
  await ws.waitForTimeout(2500)
  note(`workspace window at 2.5 s: ${await state(ws)}`)
  await ws.waitForTimeout(5000)
  await shot(ws, 'workspace-window')
  note(`workspace window: ${await state(ws)}`)
  note(`workspace window top-right: ${await topRight(ws)}`)
  await ws.keyboard.press('Control+Backquote')
  await ws.waitForTimeout(1500)
  await shot(ws, 'workspace-window-toggled')
  note(`workspace window after Ctrl+\`: ${await state(ws)}`)
})

// oxlint-disable-next-line no-empty-pattern -- Playwright test callbacks require object destructuring here.
test('ui shots 10 restart', async ({}, testInfo) => {
  test.setTimeout(300_000)
  const repoPath = fs.readFileSync(TEST_REPO_PATH_FILE, 'utf-8').trim()
  const session = createRestartSession(testInfo)
  let first = await session.launch()
  await steadyApp(first.app)
  try {
    await sizeWindow(first.app)
    await attachRepoAndOpenTerminal(first.page, repoPath)
    await first.page.waitForTimeout(2000)
    await toggle(first.page)
    // Write the ratio through the same path a drag uses.
    const seam = await first.page.evaluate(() => {
      const panel = document.querySelector('[data-passero-bottom-panel=""]')
      const r = panel?.previousElementSibling?.getBoundingClientRect()
      return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null
    })
    if (seam) {
      await first.page.mouse.move(seam.x, seam.y)
      await first.page.mouse.down()
      await first.page.mouse.move(seam.x, seam.y - 100, { steps: 6 })
      await first.page.mouse.up()
      await first.page.waitForTimeout(1500)
    }
    note(`restart, before close: ${await state(first.page)}`)
    await session.close(first.app)
    first = await session.launch()
    await steadyApp(first.app)
    await sizeWindow(first.app)
    await waitForSessionReady(first.page)
    await first.page.waitForTimeout(4000)
    note(`restart, after relaunch: ${await state(first.page)}`)
    await shot(first.page, 'after-restart')
    // A terminal in the main area, panel closed, restart again.
    await first.page.evaluate(() => {
      const s = window.__store!.getState()
      const id = s.activeWorktreeId!
      const gid = s.groupsByWorktree[id]?.find((g) => g.tabOrder.length === 0)?.id
      if (gid) {
        s.createTab(id, gid, undefined, { activate: true })
      }
    })
    await first.page.waitForTimeout(2000)
    await toggle(first.page)
    note(`restart 2, before close: ${await state(first.page)}`)
    await session.close(first.app)
    first = await session.launch()
    await steadyApp(first.app)
    await sizeWindow(first.app)
    await waitForSessionReady(first.page)
    await first.page.waitForTimeout(4000)
    note(`restart 2, after relaunch: ${await state(first.page)}`)
    await toggle(first.page)
    note(`restart 2, Ctrl+\` after relaunch: ${await state(first.page)}`)
    await shot(first.page, 'after-restart-2')
  } finally {
    await session.dispose(first.app)
  }
})

test('ui shots 10 split main', async ({ orcaPage: page, electronApp }) => {
  test.setTimeout(240_000)
  await sizeWindow(electronApp)
  await waitForActiveWorktree(page)
  await ensureTerminalVisible(page)
  await setTheme(page, 'dark')
  // Mark the main group's body to see whether the first Ctrl+` remounts it.
  await page.evaluate(() => {
    window.__mainBody = document.querySelector('[data-tab-group-body-id]')
  })
  await page.evaluate(() => {
    const s = window.__store!.getState()
    const id = s.activeWorktreeId!
    const gid = s.activeGroupIdByWorktree[id] ?? s.groupsByWorktree[id]?.[0]?.id
    const right = s.createEmptySplitGroup(id, gid!, 'right')
    if (right) {
      s.createTab(id, right, undefined, { activate: true })
    }
  })
  await page.waitForTimeout(2000)
  note(
    `marked main body: ${await page.evaluate(() => {
      const s = window.__store!.getState()
      const layout = s.layoutByWorktree[s.activeWorktreeId!]!
      const id =
        layout.type === 'leaf'
          ? layout.groupId
          : layout.first.type === 'leaf'
            ? layout.first.groupId
            : layout.first.first.type === 'leaf'
              ? layout.first.first.groupId
              : undefined
      const el = document.querySelector(`[data-tab-group-body-id="${id}"]`)
      window.__mainBody = el
      const dock = el?.closest('[data-passero-bottom-dock]')
      window.__probes = {
        dock,
        mainBox: dock?.firstElementChild,
        surface: el?.closest('[data-workspace-surface-id]'),
        canvas: el?.closest('.tab-group-canvas'),
        panelCard: el?.parentElement
      }
      return `${id} found=${Boolean(el)}`
    })}`
  )
  note(`split main before panel: ${await state(page)}`)
  const rightGroup = await page.evaluate(
    () =>
      window.__store!.getState().activeGroupIdByWorktree[
        window.__store!.getState().activeWorktreeId!
      ]
  )
  // Two quick presses while main places the first panel.
  await page.keyboard.press('Control+Backquote')
  await page.keyboard.press('Control+Backquote')
  await page.waitForTimeout(2500)
  note(`after two quick Ctrl+\`: ${await state(page)}`)
  note(
    `main body kept after the first panel: ${await page.evaluate(() => document.contains(window.__mainBody))}; probes ${await page.evaluate(
      () =>
        Object.entries(window.__probes)
          .map(([k, v]) => `${k}=${v ? document.contains(v) : 'none'}`)
          .join(' ')
    )}`
  )
  if (!(await state(page)).includes('panel=y=')) {
    await toggle(page)
  }
  note(`split main after Ctrl+\`: ${await state(page)}`)
  note(`split main panel terminals: ${await panelTerminals(page)}`)
  await shot(page, 'split-main-open')
  await toggle(page)
  note(
    `closed again; focus back on the right group: ${await page.evaluate((g) => window.__store!.getState().activeGroupIdByWorktree[window.__store!.getState().activeWorktreeId!] === g, rightGroup)}`
  )
  await toggle(page)

  // Opened from the right group, then the left group is used, then maximize and close: focus goes back to the left one.
  const leftGroup = await page.evaluate(() => {
    const s = window.__store!.getState()
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the right split and the open panel make the root split(split(left, right), panel), so first.first is the left leaf
    const layout = s.layoutByWorktree[s.activeWorktreeId!] as {
      first: { first: { groupId: string } }
    }
    return layout.first.first.groupId
  })
  await page.evaluate(
    (g) => window.__store!.getState().focusGroup(window.__store!.getState().activeWorktreeId!, g),
    leftGroup
  )
  await page.waitForTimeout(600)
  await page.getByRole('button', { name: /^(Maximize|最大化)$/ }).click({ force: true })
  await page.waitForTimeout(800)
  await page.getByRole('button', { name: /^(Close \(|关闭（)/ }).click({ force: true })
  await page.waitForTimeout(800)
  note(
    `left group used, maximize, close; focus back on the left group: ${await page.evaluate((g) => window.__store!.getState().activeGroupIdByWorktree[window.__store!.getState().activeWorktreeId!] === g, leftGroup)}`
  )
  await toggle(page)

  // Focus the main area, then maximize: the panel takes the focus; a main tab click restores.
  await page.evaluate(
    (g) => window.__store!.getState().focusGroup(window.__store!.getState().activeWorktreeId!, g),
    rightGroup
  )
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: /^(Maximize|最大化)$/ }).click({ force: true })
  await page.waitForTimeout(1000)
  note(`maximized from a main-area focus: ${await state(page)}`)
  await page.evaluate(
    (g) => window.__store!.getState().focusGroup(window.__store!.getState().activeWorktreeId!, g),
    rightGroup
  )
  await page.waitForTimeout(1000)
  note(
    `main group focused while maximized: maximized=${await page.getByRole('button', { name: /^(Restore|还原)$/ }).count()} ${await state(page)}`
  )

  // Split the panel's tab into a second group, then close the first group's tab: the panel keeps both and stays.
  await page.getByRole('button', { name: /^(New terminal|新建终端)$/ }).click({ force: true })
  await page.waitForTimeout(2000)
  await page.evaluate(() => {
    const s = window.__store!.getState()
    const id = s.activeWorktreeId!
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the panel is open and split here, so the root is the main area split from the panel
    const layout = s.layoutByWorktree[id] as PanelLayout
    const ids = (n: TabGroupLayoutNode): string[] =>
      n.type === 'leaf' ? [n.groupId] : [...ids(n.first), ...ids(n.second)]
    const panelGroup = ids(layout.second)[0]
    const tabs = (s.unifiedTabsByWorktree[id] ?? []).filter((t) => t.groupId === panelGroup)
    s.dropUnifiedTab(tabs.at(-1)!.id, { groupId: panelGroup, splitDirection: 'right' })
  })
  await page.waitForTimeout(2000)
  note(`panel split into two groups: ${await state(page)}`)
  note(
    `saved after split: ${await page.evaluate(() => localStorage.getItem('passero.bottomPanel.panels'))}`
  )
  await page.evaluate(() => {
    const s = window.__store!.getState()
    const id = s.activeWorktreeId!
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the panel is open and split here, so the root is the main area split from the panel
    const layout = s.layoutByWorktree[id] as PanelLayout
    const ids = (n: TabGroupLayoutNode): string[] =>
      n.type === 'leaf' ? [n.groupId] : [...ids(n.first), ...ids(n.second)]
    const first = ids(layout.second)[0]
    for (const t of (s.unifiedTabsByWorktree[id] ?? []).filter((t) => t.groupId === first)) {
      if (t.contentType === 'terminal') {
        s.closeTab(t.entityId)
      }
    }
  })
  await page.waitForTimeout(2000)
  note(`first panel group closed: ${await state(page)}`)
  note(
    `panel elements: ${await page.evaluate(() => [...document.querySelectorAll('[data-passero-bottom-panel]')].map((el) => `${el.getAttribute('data-passero-bottom-panel') || 'open'} h=${Math.round(el.getBoundingClientRect().height)}`).join(', '))}; docks: ${await page.evaluate(() => document.querySelectorAll('[data-passero-bottom-dock]').length)}; layout ${await page.evaluate(
      () => {
        const s = window.__store!.getState()
        return JSON.stringify(s.layoutByWorktree[s.activeWorktreeId!])
      }
    )}`
  )
  await page.waitForTimeout(3000)
  note(`3 s later: ${await state(page)}`)
  await toggle(page)
  note(`Ctrl+\` after that: ${await state(page)}`)
  await toggle(page)
  note(`Ctrl+\` again: ${await state(page)}`)
  await shot(page, 'panel-two-groups')
})
