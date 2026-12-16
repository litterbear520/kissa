// UI check driver "home": the Router and Projects pages with the prototype's data, one shot per prototype screen
// (names match super-agent docs/html/passero-home-1216 shots so the side-by-side page pairs them).
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { test } from './fixture'
import { waitForActiveWorktree } from '../../../tests/e2e/desktop/renderer-probes/store'
import { capture } from './capture'
import type {
  HomeRoute,
  RightTab,
  homeActions,
  useHomeStore
} from '../../../src/renderer/src/passero/projects/store'

type HomeProbe = {
  store: typeof useHomeStore
  actions: typeof homeActions
  loadPrototypeSeed: () => Promise<void>
  goHome: (route: HomeRoute) => void
  openWorkerTab: (id: string) => void
  openNewProjectDialog: () => void
  openHomeSettings: (section: 'general', projectId: string | null) => void
}

const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'shots-home')
const PREFIX = process.env.SHOT_PREFIX ?? 'passero'
const REPOS = ['super-agent', 'passero', 'cst-ros', 'littlebear-api', 'Blog']

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-home-'))
const stubDir = path.join(work, 'bin')
fs.mkdirSync(stubDir)

// Terminal stubs print what the prototype's terminal Router, Lead and Workers show, then wait.
const E = '\\033['
const tui = (name: string, lines: string[]): string => {
  const file = path.join(stubDir, name)
  const body = lines.map((l) => `printf '%b\\n' "${l.replace(/"/g, '\\"')}"`).join('\n')
  fs.writeFileSync(file, `#!/bin/sh\nclear\n${body}\nsleep 3600\n`, { mode: 0o755 })
  return file
}
const banner = (who: string) =>
  `${E}38;5;173m╭──────────────────────────────────────────────╮${E}0m\n${E}38;5;173m│${E}0m ${E}38;5;173m✻${E}0m ${E}1mClaude Code${E}0m ${E}38;5;173mOpus 5.5 · ${who}${E}0m`
const u = (t: string) => `${E}2m>${E}0m ${t}`
const a = (t: string) => `● ${t}`
const w = (t: string) => `${E}2m  ⎿ Worker “${t}”${E}0m`

const ROUTER = tui('router-stub', [
  banner('Router · --channels qq,discord'),
  '',
  u(`${E}36m<channel source="qq">${E}0m 帮我看看今天充值正常吗`),
  a('好，派了一个 Worker 去对账。'),
  w('查今天的充值'),
  u(`${E}36m<channel source="discord">${E}0m 博客那篇 Fable 指南第三节有错字`),
  a('收到，交给 Blog 的 Worker 了。'),
  w('改博客错字'),
  a('改好了：第 3 节“推里”改成“推理”，“上下问”改成“上下文”。预览已经更新，等你验收。'),
  w('改博客错字'),
  u(`${E}36m<channel source="passero">${E}0m cst-ros 那边评估做到哪了`),
  a(
    '语音评估：在做 2 件，等你 2 件。“选数据集”要你拿主意，“报告 v1”写好了等你看。第二轮对照跑到 312/500。'
  ),
  a(
    '充值对到 14:00，有 2 笔支付回调没到账。这是这周第三次了，我想把对账开成一个 Project，选项在下面。'
  ),
  w('查今天的充值')
])
const LEAD2 = tui('lead-passero-stub', [
  banner('Lead · Passero 开发'),
  '',
  a('早上的上游合并做完了：1.4.312 合进 main，测试全过。发不发布要你定，选项在下面。'),
  w('发不发布 1.4.312-passero.1'),
  u('Windows 安装包签名还是失败，修一下'),
  a('交给 Codex 在 Windows 上修，已经是第三轮了。'),
  w('修 Windows 打包签名'),
  u('照 Claude 的 Project 做三种原型'),
  a('好，开了一个 Worker。'),
  w('三种原型')
])
const LEAD1 = tui('lead-cst-stub', [
  banner('Lead · cst-ros 语音评估'),
  '',
  a('你好，这里是 cst-ros 语音评估。你交代的事我开 Worker 去做，做完或要你拿主意时我在这里说。'),
  u('先把评估跑起来，数据你帮我看看用哪份。另外把失败的录音整理一下。'),
  a('好，开了两个 Worker：选评估用哪个数据集、整理失败用例'),
  a('报告 v1 写好了：识别率 94.1%，首字延迟 P50 820ms、P95 1.4s，打断成功率 88%。'),
  u('再用新的 VAD 参数再跑一轮对照'),
  a('好，交给一个新的 Worker，跑在 Windows 那台连着板子的电脑上。')
])
const workerStub = (name: string, title: string, lines: string[]) =>
  tui(name, [banner(`Worker · ${title}`), '', ...lines])

test.use({
  launchEnv: { PATH: [stubDir, process.env.PATH ?? ''].join(path.delimiter) },
  orcaAppExtraArgs: ['--force-color-profile=srgb', '--force-device-scale-factor=1'],
  screenshot: 'off',
  trace: 'off'
})

async function sizeWindow(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    for (const win of BrowserWindow.getAllWindows()) {
      win.setContentSize(1440, 900)
    }
  })
}

async function shot(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(900)
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  await capture(page, { path: path.join(SHOT_DIR, `${PREFIX}-${name}.png`) })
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

/** A terminal tab in a workspace that runs a stub; returns its tab id once its pane is up. */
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

test('ui shots home', async ({ orcaPage: page, electronApp }) => {
  test.setTimeout(600_000)
  await sizeWindow(electronApp)
  await page.evaluate(() => localStorage.setItem('orca.workspaceBoardMovedHintSeen.v1', 'true'))
  await page.reload()
  await waitForActiveWorktree(page)
  await page.evaluate(async () => {
    await window.__store!.getState().updateSettings({ uiLanguage: 'zh', theme: 'dark' })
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
  const workers: Record<string, string> = {
    w11: await openStub(
      page,
      ws['cst-ros']!,
      workerStub('w11', '选评估用哪个数据集', [
        a('先列步骤，再一步一步做。'),
        '  ✔ 列出能用的数据',
        '  ✔ 估每份数据跑一遍的时间',
        '  ◻ 等你选数据',
        '  ◻ 跑第一轮'
      ])
    ),
    w12: await openStub(
      page,
      ws['cst-ros']!,
      workerStub('w12', '语音评估报告 v1', [
        a('报告写好了：识别率 94.1%，首字延迟 P50 820ms、P95 1.4s，打断成功率 88%。')
      ])
    ),
    w22: await openStub(
      page,
      ws.passero!,
      workerStub('w22', '修 Windows 打包签名', [a('第三轮：换成 signtool 的 /fd sha256')])
    ),
    r4: router
  }

  await page.evaluate(
    ({ router, lead1, lead2, workers, ws }) => {
      const home: HomeProbe = Reflect.get(window, '__passeroHome')
      return home.loadPrototypeSeed().then(() => {
        const s = home.store.getState()
        const ref = (worktreeId: string, tabId: string) => ({ worktreeId, tabId, hostId: null })
        const items = { ...s.items }
        for (const [id, tabId] of Object.entries(workers)) {
          const repo = id === 'w22' ? 'passero' : id === 'r4' ? 'super-agent' : 'cst-ros'
          items[id] = { ...items[id], session: ref(ws[repo], tabId) }
        }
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

  await page.evaluate(() => window.__store!.getState().setRightSidebarOpen?.(true))
  await go({ kind: 'router' })
  await shot(page, '01-router-items')
  for (const [name, tab] of [
    ['02-router-chats', 'chats'],
    ['03-router-conn', 'connectors'],
    ['04-router-files', 'files'],
    ['05-router-report', 'view:report']
  ] as const) {
    await rightTab(tab)
    await shot(page, name)
  }
  await rightTab('items')
  await go({ kind: 'project', id: 'p1' })
  await shot(page, '06-project-chat-lead')
  await go({ kind: 'project', id: 'p2' })
  await shot(page, '07-project-term-lead')
  await go({ kind: 'project', id: 'p1' })
  await openWorker('w11')
  await shot(page, '08-worker-decide')
  await openWorker('w12')
  await shot(page, '09-worker-review')
  await go({ kind: 'project', id: 'p2' })
  await openWorker('w22')
  await shot(page, '10-worker-terminal')
  await go({ kind: 'projects' })
  await shot(page, '11-projects-page')
  await go({ kind: 'router' })
  await page.evaluate(() => {
    const home: HomeProbe = Reflect.get(window, '__passeroHome')
    home.openNewProjectDialog()
  })
  await shot(page, '12-new-project')
  await page.keyboard.press('Escape')
  await go({ kind: 'project', id: 'p1' })
  await page.evaluate(() => {
    const home: HomeProbe = Reflect.get(window, '__passeroHome')
    home.openHomeSettings('general', 'p1')
  })
  await shot(page, '13-settings-general')
  await page.keyboard.press('Escape')
  await go({ kind: 'router' })
  await openWorker('r4')
  await shot(page, '21-router-ask-open')
  await go({ kind: 'project', id: 'p1' })
  await rightTab('files')
  await shot(page, '23-project-rsb-files')
  await rightTab('connectors')
  await shot(page, '24-project-rsb-conn')
})
