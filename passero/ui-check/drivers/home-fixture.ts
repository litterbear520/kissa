import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { WORKERS } from './home-workers'
import { LEAD1, LEAD2, ROUTER, stubDir, work, workerStub } from './home-stubs'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import type {
  HomeRoute,
  RightTab,
  homeActions,
  useHomeStore
} from '../../../src/renderer/src/passero/projects/store'

export type HomeProbe = {
  store: typeof useHomeStore
  actions: typeof homeActions
  loadPrototypeSeed: () => Promise<void>
  goHome: (route: HomeRoute) => void
  openWorkerTab: (id: string) => void
  openNewProjectDialog: () => void
  openHomeSettings: (section: 'general', projectId: string | null) => void
  setProjectTree: (on: boolean) => void
  showPageTab: (owner: OwnerKey, tabId: string) => void
  closePageTab: (owner: OwnerKey, tabId: string) => void
}

const REPOS = ['super-agent', 'passero', 'cst-ros', 'littlebear-api', 'Blog']

export const HOME_APP_OPTIONS = {
  launchEnv: { PATH: [stubDir, process.env.PATH ?? ''].join(path.delimiter) },
  orcaAppExtraArgs: ['--force-color-profile=srgb', '--force-device-scale-factor=1'],
  // The prototype's sidebar lists only its own five repos, not the e2e harness's seeded one.
  seedTestRepo: false,
  screenshot: 'off' as const,
  trace: 'off' as const
}

export async function sizeWindow(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    for (const win of BrowserWindow.getAllWindows()) {
      win.setContentSize(1440, 900)
    }
  })
}

function makeRepo(name: string): string {
  const dir = path.join(work, 'repos', name)
  fs.mkdirSync(dir, { recursive: true })
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' })
  git('init', '-q', '-b', 'main')
  fs.writeFileSync(path.join(dir, 'README.md'), `# ${name}\n`)
  git('add', '.')
  git('-c', 'user.name=ui', '-c', 'user.email=ui@example.com', 'commit', '-qm', 'init')
  return dir
}

type Seeded = { repoIdByName: Record<string, string>; mainWorktree: Record<string, string> }

async function addRepos(page: Page): Promise<Seeded> {
  const paths = REPOS.map(makeRepo)
  return page.evaluate(
    async ({ paths, names }) => {
      const store = window.__store!
      for (const p of paths) {
        const result = await window.api.repos.add({ path: p })
        if ('error' in result) {
          throw new Error(result.error)
        }
      }
      await store.getState().fetchRepos({ runtimeEnvironmentId: null, throwOnError: true })
      const repoIdByName: Record<string, string> = {}
      const mainWorktree: Record<string, string> = {}
      for (const name of names) {
        const repo = store
          .getState()
          .repos.find((r) => r.displayName === name || r.path.endsWith(`/${name}`))
        if (!repo) {
          throw new Error(`repo ${name} missing`)
        }
        repoIdByName[name] = repo.id
        await store.getState().fetchWorktrees(repo.id)
        const main = (store.getState().worktreesByRepo[repo.id] ?? []).find((w) => w.isMainWorktree)
        if (main) {
          mainWorktree[name] = main.id
        }
      }
      return { repoIdByName, mainWorktree }
    },
    { paths, names: REPOS }
  )
}

let stubCount = 0
async function openStub(page: Page, worktreeId: string, command: string): Promise<string> {
  const id = `home-tab-${++stubCount}`
  return page.evaluate(
    async ({ worktreeId, command, id }) => {
      const store = window.__store!
      store.getState().setActiveWorktree(worktreeId)
      store.getState().createTab(worktreeId, undefined, undefined, {
        id,
        pendingStartup: { command }
      })
      return id
    },
    { worktreeId, command, id }
  )
}

// The prototype's three Bots (core.js BOTS), each made through the app's own bots.create.
const BOTS = [
  { name: '巧克力', avatar: 'mascot:A1', avatarColor: '#5a4636' },
  { name: '香草', avatar: 'mascot:E1', avatarColor: '#4d5a4a' },
  { name: '草莓', avatar: 'mascot:A1', avatarColor: '#5a3644' }
]

async function addBots(page: Page): Promise<void> {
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

export async function seedHome(page: Page, electronApp: ElectronApplication) {
  await sizeWindow(electronApp)
  await page.evaluate(() => localStorage.setItem('orca.workspaceBoardMovedHintSeen.v1', 'true'))
  await page.reload()
  await page.waitForFunction(() => window.__store?.getState().workspaceSessionReady === true)
  // The prototype's terminal type and padding (app.css .tui: 12.5px, line-height 1.6, padding 14px 18px).
  await page.evaluate(async () => {
    await window.__store!.getState().updateSettings({
      uiLanguage: 'zh',
      theme: 'dark',
      terminalGpuAcceleration: 'off',
      terminalFontSize: 12,
      terminalLineHeight: 1.45,
      terminalFontWeight: 400,
      terminalPaddingX: 18,
      terminalPaddingY: 14,
      // Answered already, as a user who said no to the offer; its toast would cover the panel.
      claudeCodeThemeSyncOffer: 'settled',
      // The floating workspace's trigger sits in the status bar instead of over the right panel.
      floatingTerminalTriggerLocation: 'status-bar'
    })
    window.__store!.getState().setRightSidebarWidth(330)
  })
  await page
    .getByRole('button', { name: /^(不用了|No thanks)$/ })
    .click({ timeout: 8000 })
    .catch(() => undefined)

  const seeded = await addRepos(page)
  const ws = seeded.mainWorktree
  const router = await openStub(page, ws['super-agent']!, ROUTER)
  const lead1 = await openStub(page, ws['cst-ros']!, LEAD1)
  const lead2 = await openStub(page, ws.passero!, LEAD2)
  // The prototype's Workers have no branches: each sits under its repo's main workspace.
  const worktrees = Object.fromEntries(WORKERS.map((w) => [w.id, ws[w.repo]!]))
  await addBots(page)
  // Folded as in the prototype (core.js repoOpen): only littlebear-api and Blog open.
  await page.evaluate(
    (ids) => {
      const s = window.__store!.getState()
      s.setCollapsedGroups(
        new Set([...s.collapsedGroups, ...ids.map((id) => `project:repo:${id}`)])
      )
    },
    ['super-agent', 'passero', 'cst-ros'].map((n) => seeded.repoIdByName[n]!)
  )
  // Every Worker's sidebar row is a record without a terminal that carries its agent status: a status on a live
  // stub terminal hides what it prints. A Worker gets its live terminal when a screen opens it (startWorker).
  const ROW_LEAF = '00000000-0000-4000-8000-000000000001'
  const workers: Record<string, { tab: string | null; worktreeId: string; row: string }> = {}
  for (const w of WORKERS) {
    const worktreeId = worktrees[w.id]!
    workers[w.id] = {
      tab: null,
      worktreeId,
      row: `home-row-${w.id}`
    }
  }
  await page.evaluate(
    ({ rows, leaf }) => {
      const store = window.__store!
      const now = Date.now()
      const tabsByWorktree = { ...store.getState().tabsByWorktree }
      for (const r of rows) {
        tabsByWorktree[r.worktreeId] = [
          ...(tabsByWorktree[r.worktreeId] ?? []),
          {
            id: r.row,
            ptyId: null,
            worktreeId: r.worktreeId,
            title: r.title,
            customTitle: null,
            color: null,
            sortOrder: 100,
            createdAt: now
          }
        ]
      }
      store.setState({ tabsByWorktree })
      for (const r of rows) {
        store
          .getState()
          .setAgentStatus(
            `${r.row}:${leaf}`,
            { state: r.state, prompt: r.title, agentType: r.agent },
            r.agent,
            undefined,
            { worktreeId: r.worktreeId }
          )
      }
    },
    { rows: WORKERS.map((w) => ({ ...w, ...workers[w.id]! })), leaf: ROW_LEAF }
  )
  await page.waitForTimeout(1500)

  await page.evaluate(
    ({ router, lead1, lead2, workers, ws }) => {
      const home: HomeProbe = Reflect.get(window, '__passeroHome')
      return home.loadPrototypeSeed().then(() => {
        const s = home.store.getState()
        const ref = (worktreeId: string, tabId: string | null) => ({
          worktreeId,
          tabId,
          hostId: null
        })
        const items = { ...s.items }
        for (const [id, w] of Object.entries(workers)) {
          items[id] = { ...items[id], session: ref(w.worktreeId, w.tab) }
        }
        items.r4 = { ...items.r4, session: ref(ws['super-agent'], router) }
        home.store.setState({
          router: { ...s.router, session: ref(ws['super-agent'], router) },
          projects: s.projects.map((p) => ({
            ...p,
            leadSession: ref(
              p.id === 'p1' ? ws['cst-ros'] : ws.passero,
              p.id === 'p1' ? lead1 : lead2
            )
          })),
          items
        })
      })
    },
    { router, lead1, lead2, workers, ws }
  )

  await page.evaluate(() => {
    const s = window.__store!.getState()
    for (const repo of s.repos ?? []) {
      s.dismissSetupScriptPrompt?.(repo.id)
    }
  })
  const go = (route: HomeRoute) =>
    page.evaluate((r) => {
      const home: HomeProbe = Reflect.get(window, '__passeroHome')
      home.goHome(r)
    }, route)
  const openWorker = (id: string) =>
    page.evaluate((x) => {
      const home: HomeProbe = Reflect.get(window, '__passeroHome')
      home.openWorkerTab(x)
    }, id)
  const rightTab = (t: RightTab) =>
    page.evaluate((x) => {
      const home: HomeProbe = Reflect.get(window, '__passeroHome')
      home.actions.setRightTab(x)
    }, t)

  const startWorker = async (id: string) => {
    const w = WORKERS.find((x) => x.id === id)!
    const worktreeId = workers[id]!.worktreeId
    const tab = await openStub(page, worktreeId, workerStub(w.id, w.screen!))
    await page.waitForTimeout(1200)
    await page.evaluate(
      ({ id, worktreeId, tab }) => {
        const home: HomeProbe = Reflect.get(window, '__passeroHome')
        const s = home.store.getState()
        home.store.setState({
          items: {
            ...s.items,
            [id]: { ...s.items[id]!, session: { worktreeId, tabId: tab, hostId: null } }
          }
        })
      },
      { id, worktreeId, tab }
    )
  }
  return { go, openWorker, rightTab, startWorker }
}
