// UI check driver "home-backend": the Router and Projects behind the pages, run end to end with stub agents.
// A stub `claude` plays the Router and the Lead, a stub `codex` plays a Worker; no real model is called.
// It writes what it saw to $SHOT_DIR/home-backend.json and shoots the Project page.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Page } from '@stablyai/playwright-test'
import { test } from './fixture'
import { waitForActiveWorktree } from '../../../tests/e2e/desktop/renderer-probes/store'
import { capture } from './capture'

const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), 'shots-home-backend')
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-home-backend-'))
const stubDir = path.join(work, 'bin')
const logDir = path.join(work, 'log')
fs.mkdirSync(stubDir)
fs.mkdirSync(logDir)
const cliEntry = path.join(process.cwd(), 'out', 'cli', 'index.js')

// The app's own CLI as its terminals reach it; never a globally installed one.
const ORCA = `[ -n "\${ORCA_USER_DATA_PATH:-}" ] || export ORCA_USER_DATA_PATH="$(cat "${work}/userdata")"
orca_cli() {
  if [ -n "\${ORCA_CLI_COMMAND:-}" ] && [ -x "\${ORCA_CLI_COMMAND}" ]; then "\${ORCA_CLI_COMMAND}" "$@"
  else node "${cliEntry}" "$@"; fi
}`

// Orca asks every agent for its version, help and features before it launches one; those calls answer and leave.
const PROBES = `case "\${1:-}" in --version|-V|-v|--help|-h|help|features|login|mcp) echo "stub 1.0.0"; exit 0;; esac`

const stub = (name: string, body: string) =>
  fs.writeFileSync(
    path.join(stubDir, name),
    `#!/bin/sh\n${PROBES}\n${ORCA}\nLOG="${logDir}"\n${body}\n`,
    { mode: 0o755 }
  )

// Router and Lead: greet, then a Lead hands one task to a codex Worker and logs every wake it gets.
stub(
  'claude',
  `id=$$
{ echo "argv: $*"; echo "pwd: $(pwd)"; env | grep '^ORCA_' | sort; } > "$LOG/claude-$id.log"
echo "你好，我在 $(basename "$(pwd)")。"
case "$(pwd)" in
  */projects/*)
    orca_cli orchestration worker-start --spec "选评估数据集，要用户拿主意时照 Worker 的话提问" --task-title "选评估用哪个数据集" --agent codex --worktree current --json > "$LOG/worker-start.json" 2>&1 &
    ;;
esac
while IFS= read -r line; do echo "$line" >> "$LOG/claude-$id-wakes.log"; done`
)

stub(
  'codex',
  `id=$$
{ echo "argv: $*"; echo "pwd: $(pwd)"; env | grep '^ORCA_' | sort; } > "$LOG/codex-$id.log"
q=$(printf '%s\\n%s\\n%s\\n%s' '评估用哪份数据？' '数据决定报告能不能和上次比。' '- 内部录音 | 上个月录的真实对话 | +最接近真实使用 | -没有对照' '- AISHELL-3 (推荐) | 公开集 | +能和论文对照 | -口音单一')
orca_cli orchestration ask --question "$q" --options "内部录音,AISHELL-3" --wait --timeout-ms 600000 --json > "$LOG/ask-$id.json" 2>&1
orca_cli orchestration send --type worker_done --subject "选好了" --body "用 $(cat "$LOG/ask-$id.json" | tr -d '\\n' | head -c 300)" --outcome succeeded --json > "$LOG/done-$id.json" 2>&1
sleep 3600`
)

test.use({
  launchEnv: { PATH: [stubDir, process.env.PATH ?? ''].join(path.delimiter) },
  orcaAppExtraArgs: ['--force-color-profile=srgb', '--force-device-scale-factor=1'],
  screenshot: 'off',
  trace: 'off'
})

function gitRepo(dir: string, files: Record<string, string> = { 'README.md': '# repo\n' }): string {
  fs.mkdirSync(dir, { recursive: true })
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' })
  git('init', '-q', '-b', 'main')
  for (const [name, text] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name), text)
  }
  git('add', '.')
  git('-c', 'user.name=ui', '-c', 'user.email=ui@example.com', 'commit', '-qm', 'init')
  return dir
}

const seen: Record<string, unknown> = {}
const note = (key: string, value: unknown) => {
  seen[key] = value
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  fs.writeFileSync(path.join(SHOT_DIR, 'home-backend.json'), JSON.stringify(seen, null, 2))
}

async function backend<T>(page: Page, fn: string, ...args: unknown[]): Promise<T> {
  return page.evaluate(
    async ({ fn, args }) => {
      const b = await (window as any).__passeroHome.backend()
      return b[fn](...args)
    },
    { fn, args }
  )
}

const rpc = <T = any>(page: Page, method: string, params: unknown = {}) =>
  backend<T>(page, 'rpc', method, params).catch((e: Error) => ({ error: String(e.message ?? e) }))

async function until<T>(read: () => Promise<T | null | undefined>, ms: number): Promise<T | null> {
  const end = Date.now() + ms
  for (;;) {
    const v = await read()
    if (v || Date.now() > end) {
      return v ?? null
    }
    await new Promise((r) => setTimeout(r, 1000))
  }
}

const logs = () =>
  Object.fromEntries(
    fs.readdirSync(logDir).map((f) => [f, fs.readFileSync(path.join(logDir, f), 'utf8')])
  )

test('home backend', async ({ orcaPage: page, electronApp }) => {
  test.setTimeout(400_000)
  await electronApp.evaluate(({ BrowserWindow }) => {
    for (const win of BrowserWindow.getAllWindows()) {
      win.setContentSize(1440, 900)
    }
  })
  fs.writeFileSync(
    path.join(work, 'userdata'),
    await electronApp.evaluate(({ app }) => app.getPath('userData'))
  )
  await waitForActiveWorktree(page)
  await page.evaluate(async () => {
    await window.__store!.getState().updateSettings({
      uiLanguage: 'zh',
      theme: 'dark',
      agentDefaultSurface: 'terminal'
    } as never)
  })
  const app = gitRepo(path.join(work, 'repos', 'cst-ros'))
  const home = gitRepo(path.join(work, 'repos', 'home'), { 'AGENTS.md': '# 我的 Home\n\n自己写的规则。\n' })
  const appRepoId = await page.evaluate(async (p) => {
    const added = await window.api.repos.add({ path: p })
    await window.__store!.getState().fetchRepos({ runtimeEnvironmentId: null })
    return 'repo' in added ? added.repo.id : added.error
  }, app)
  note('appRepoId', appRepoId)

  const terminal = { model: null, effort: null, surface: 'terminal' }
  await backend(page, 'setupHome', {
    home: { repoPath: home },
    lead: { agent: 'claude', ...terminal },
    worker: { agent: 'codex', ...terminal }
  })
  const read = (p: string) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null)
  note('afterSetup', {
    homeAgents: read(path.join(home, 'AGENTS.md')),
    homeClaude: read(path.join(home, 'CLAUDE.md')),
    gitignore: read(path.join(home, '.gitignore')),
    routerAgents: read(path.join(home, 'router', 'AGENTS.md')),
    routerMemory: read(path.join(home, 'router', 'memory', 'MEMORY.md')),
    state: read(path.join(home, '.passero', 'state.json')),
    homeStoreRouter: await page.evaluate(() => (window as any).__passeroHome.store.getState().router),
    folderWorkspaces: await page.evaluate(() =>
      window.__store!.getState().folderWorkspaces.map((w: any) => ({ id: w.id, path: w.folderPath, name: w.name }))
    )
  })

  await backend(page, 'createProject', {
    name: '语音评估',
    glyph: { icon: 'wave', color: '#4fb67a' },
    goal: '给语音链路做一次可重复的评估。',
    instructions: '评估脚本放 tools/eval/。',
    repos: [appRepoId],
    lead: { agent: 'claude', ...terminal },
    worker: { agent: 'codex', ...terminal }
  })
  const project = path.join(home, 'projects', '语音评估')
  note('afterCreate', {
    projectAgents: read(path.join(project, 'AGENTS.md')),
    projectClaude: read(path.join(project, 'CLAUDE.md')),
    files: fs.existsSync(path.join(project, 'files')),
    state: read(path.join(home, '.passero', 'state.json')),
    homeStoreProjects: await page.evaluate(() =>
      (window as any).__passeroHome.store.getState().projects.map((p: any) => ({
        id: p.id,
        goal: p.goal,
        repos: p.repos,
        leadSession: p.leadSession,
        lead: p.lead,
        worker: p.worker
      }))
    )
  })

  const home$ = (expr: string) => page.evaluate((e) => eval(e), expr)
  const items = async () => {
    await backend(page, 'refreshItems')
    return home$(
      "Object.values(window.__passeroHome.store.getState().items).map(i => ({ id: i.id, owner: i.owner, title: i.title, status: i.status, ask: i.ask, session: i.session, agent: i.agent, repo: i.repo, summary: i.summary }))"
    ) as Promise<any[]>
  }
  const asked = await until(async () => {
    const list = await items()
    return list.find((i) => i.status === 'decide' && i.ask) ?? null
  }, 120_000)
  note('logsAtAsk', logs())
  note('itemAtAsk', asked)
  const runs = await rpc(page, 'orchestration.runList', {})
  note('runList', runs)
  for (const run of (runs?.runs ?? []).filter((r: any) => !r.legacy).map((r: any) => r.id)) {
    note(`workerList:${run}`, await rpc(page, 'orchestration.workerList', { run }))
    note(`inbox:${run}`, await rpc(page, 'orchestration.inbox', { run, limit: 20 }))
  }
  if (asked) {
    await home$(`window.__passeroHome.actions.pick(${JSON.stringify(asked.id)}, 1)`)
    const answeredFile = await until(async () => {
      const f = fs.readdirSync(logDir).find((n) => n.startsWith('done-'))
      return f ?? null
    }, 60_000)
    note('logsAfterPick', logs())
    note('answeredFile', answeredFile)
    const reviewed = await until(async () => {
      const list = await items()
      return list.find((i) => i.id === asked.id && i.status === 'review') ?? null
    }, 60_000)
    note('itemAfterPick', reviewed ?? (await items()))
    await home$(`window.__passeroHome.actions.resolve([${JSON.stringify(asked.id)}])`)
    await page.waitForTimeout(1500)
    note('itemAfterResolve', (await items()).find((i) => i.id === asked.id))
    await home$(`window.__passeroHome.goHome({ kind: 'project', id: '语音评估' })`)
  }
  note('logsAtEnd', logs())
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  await capture(page, { path: path.join(SHOT_DIR, 'home-backend-project.png') })
})
