// UI check driver "home-backend": the Router and Projects behind the pages, run end to end with stub agents.
// A stub `claude` plays the Router and the Lead, a stub `codex` plays a Worker; no real model is called.
// Each step asserts what it proves and writes what it saw to $SHOT_DIR/home-backend.json.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, type Page } from '@stablyai/playwright-test'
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

// Orca asks agents for their version, help, features and app server before it launches one; those calls answer and leave.
const PROBES = `for arg in "$@"; do case "$arg" in --version|-V|--help|-h|help|features|login|mcp|app-server) echo "stub 1.0.0"; exit 0;; esac; done`

const stub = (name: string, body: string) =>
  fs.writeFileSync(
    path.join(stubDir, name),
    `#!/bin/sh\n${PROBES}\n${ORCA}\nLOG="${logDir}"\n${body}\n`,
    { mode: 0o755 }
  )

// Router and Lead: greet and report idle (OSC 7501), and a Lead hands one task to a codex Worker with the command
// its AGENTS.md gives. Every wake Orca types in is logged.
stub(
  'claude',
  `id=$$
{ echo "argv: $*"; echo "pwd: $(pwd)"; env | grep '^ORCA_' | sort; } > "$LOG/claude-$id.log"
echo "你好，我在 $(basename "$(pwd)")。"
printf '\\033[?2004h\\033]7501;state=idle:app=claude\\007'
case "$(pwd)" in
  */projects/*)
    repo=$(grep -o '仓库 id：[^）]*' AGENTS.md | head -1 | sed 's/仓库 id：//')
    orca_cli orchestration worker-start --spec "选评估数据集，要用户拿主意时照 Worker 的话提问" --task-title "选评估用哪个数据集" --agent codex --worktree new-top-level --repo "id:$repo" --json > "$LOG/worker-start.json" 2>&1 &
    ;;
esac
while [ ! -e "$LOG/stop" ]; do IFS= read -r -t 2 line && echo "$line" >> "$LOG/claude-$id-wakes.log"; done`
)

// Worker: shows a Codex-style composer and reports idle so Orca types its brief in, asks in the card format and
// waits for the answer, then reports.
stub(
  'codex',
  `id=$$
{ echo "argv: $*"; echo "pwd: $(pwd)"; env | grep '^ORCA_' | sort; } > "$LOG/codex-$id.log"
printf '\\033[?2004h'
printf 'OpenAI Codex (stub)\\n\\n› '
printf '\\033]7501;state=idle:app=codex\\007'
brief=""
while IFS= read -r line; do
  brief="$brief$line "
  while IFS= read -r -t 2 more; do brief="$brief$more "; done
  break
done
printf '%s' "$brief" > "$LOG/brief-$id.txt"
printf '\\033]7501;state=working:app=codex\\007'
task=$(printf '%s' "$brief" | grep -o 'task_[A-Za-z0-9]*' | head -1)
dispatch=$(printf '%s' "$brief" | grep -o 'ctx_[A-Za-z0-9]*' | head -1)
q=$(printf '%s\\n%s\\n%s\\n%s' '评估用哪份数据？' '数据决定报告能不能和上次比。' '- 内部录音 | 上个月录的真实对话 | +最接近真实使用 | -没有对照' '- AISHELL-3 (推荐) | 公开集 | +能和论文对照 | -口音单一')
orca_cli orchestration ask --question "$q" --options "内部录音,AISHELL-3" --wait --timeout-ms 600000 --json > "$LOG/ask-$id.json" 2>&1
orca_cli orchestration send --type worker_done --task-id "$task" --dispatch-id "$dispatch" --subject "数据集选好了" --body "按用户的选择跑：$(tr -d '\\n' < "$LOG/ask-$id.json" | head -c 300)" --outcome succeeded --json > "$LOG/done-$id.json" 2>&1
until [ -e "$LOG/stop" ]; do sleep 2; done`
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

type Ask = { options: { label: string }[]; recommended: number | null; picked: unknown }
type Item = { id: string; owner: string; status: string; summary: string; ask: Ask | null }
type Probe = {
  backend: () => Promise<Record<string, (...args: unknown[]) => unknown>>
  store: { getState: () => { items: Record<string, Item>; router: unknown; projects: unknown[] } }
  actions: {
    pick: (id: string, option: number) => void
    resolve: (ids: string[]) => void
    reopen: (id: string) => void
  }
}

async function backend<T>(page: Page, fn: string, ...args: unknown[]): Promise<T> {
  return page.evaluate(
    async ({ fn, args }) => {
      const b = await (window as unknown as { __passeroHome: Probe }).__passeroHome.backend()
      return b[fn](...args) as T
    },
    { fn, args }
  )
}

const act = (page: Page, action: 'resolve' | 'reopen' | 'pick', id: string) =>
  page.evaluate(
    ({ action, id }) => {
      const actions = (window as unknown as { __passeroHome: Probe }).__passeroHome.actions
      if (action === 'pick') {
        actions.pick(id, 1)
      } else if (action === 'resolve') {
        actions.resolve([id])
      } else {
        actions.reopen(id)
      }
    },
    { action, id }
  )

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
const read = (p: string) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null)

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
  const home = gitRepo(path.join(work, 'repos', 'home'), {
    'AGENTS.md': '# 我的 Home\n\n自己写的规则。\n'
  })
  const appRepoId = await page.evaluate(async (p) => {
    const added = await window.api.repos.add({ path: p })
    await window.__store!.getState().fetchRepos({ runtimeEnvironmentId: null })
    return 'repo' in added ? added.repo.id : added.error
  }, app)
  const state = () => JSON.parse(read(path.join(home, '.passero', 'state.json')) ?? '{}')

  // 1. setupHome: Home files, the user's own text kept, the Router in its folder workspace.
  const terminal = { model: null, effort: null, surface: 'terminal' }
  await backend(page, 'setupHome', {
    repo: { kind: 'existing', repoId: '', path: home },
    agent: 'claude',
    surface: 'terminal',
    worker: { agent: 'codex', ...terminal }
  })
  const homeAgents = read(path.join(home, 'AGENTS.md'))
  note('setupHome', {
    homeAgents,
    routerAgents: read(path.join(home, 'router', 'AGENTS.md')),
    gitignore: read(path.join(home, '.gitignore')),
    state: state()
  })
  expect(homeAgents).toContain('自己写的规则。')
  expect(homeAgents).toContain('## 其他仓库')
  expect(read(path.join(home, 'CLAUDE.md'))).toBe('@AGENTS.md\n')
  expect(read(path.join(home, 'router', 'AGENTS.md'))).toContain('## Router 的角色')
  expect(read(path.join(home, 'router', 'CLAUDE.md'))).toBe('@AGENTS.md\n')
  expect(read(path.join(home, 'router', 'memory', 'MEMORY.md'))).not.toBeNull()
  expect(read(path.join(home, '.gitignore'))).toContain('.passero/')
  expect(state().router.workspaceId).toMatch(/^folder:/)
  expect(state().router.address).toMatch(/^term_/)

  // 2. createProject: projects/<name>/ files, its own folder workspace, the Lead started there.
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
  const projectAgents = read(path.join(project, 'AGENTS.md'))
  note('createProject', { projectAgents, state: state() })
  for (const heading of ['## 目标', '## 说明', '## 仓库', '## Lead 的角色']) {
    expect(projectAgents).toContain(heading)
  }
  expect(projectAgents).toContain(`仓库 id：${appRepoId}`)
  expect(read(path.join(project, 'CLAUDE.md'))).toBe('@AGENTS.md\n')
  expect(fs.existsSync(path.join(project, 'memory', 'MEMORY.md'))).toBe(true)
  expect(fs.existsSync(path.join(project, 'files'))).toBe(true)
  const lead = state().projects['语音评估']
  expect(lead.workspaceId).not.toBe(state().router.workspaceId)
  expect(lead.terminal).toMatch(/^term_/)

  // 3. The stub Lead's worker-start makes a Worker; its ask becomes a decision card on the Project.
  const items = async (): Promise<Item[]> => {
    await backend(page, 'refreshItems')
    return page.evaluate(() =>
      Object.values(
        (window as unknown as { __passeroHome: Probe }).__passeroHome.store.getState().items
      )
    )
  }
  const asked = await until(
    async () => (await items()).find((i) => i.status === 'decide' && i.ask),
    150_000
  )
  note('decide', { item: asked, logs: logs() })
  expect(asked?.owner).toBe('project:语音评估')
  expect(asked?.ask?.options.map((o) => o.label)).toEqual(['内部录音', 'AISHELL-3'])
  expect(asked?.ask?.recommended).toBe(1)
  const id = asked!.id

  // 4. Picking answers the Worker directly; the Worker reports and the item waits for review.
  await act(page, 'pick', id)
  const answered = await until(async () => {
    const file = fs.readdirSync(logDir).find((n) => n.startsWith('ask-'))
    const text = file ? read(path.join(logDir, file)) : null
    return text?.includes('"answer"') ? text : null
  }, 90_000)
  expect(answered).toContain('"answer":"AISHELL-3"')
  const reviewed = await until(
    async () => (await items()).find((i) => i.id === id && i.status === 'review'),
    60_000
  )
  note('review', reviewed)
  expect(reviewed?.summary).toContain('AISHELL-3')

  // 5. The Lead's Run mailbox gets one line saying the user answered; the idle Lead is woken to read it.
  const mail = await backend<{ messages: { subject: string }[] }>(
    page,
    'rpc',
    'orchestration.inbox',
    { limit: 30 }
  )
  note('mail', mail)
  expect(mail.messages.some((m) => m.subject.startsWith('用户替你回答了'))).toBe(true)

  // 6. Resolve and reopen move the item between done and review.
  await act(page, 'resolve', id)
  await page.waitForTimeout(1500)
  expect((await items()).find((i) => i.id === id)?.status).toBe('done')
  await act(page, 'reopen', id)
  await page.waitForTimeout(1500)
  expect((await items()).find((i) => i.id === id)?.status).toBe('review')

  // 7. Archive stops the Lead and keeps its files; reopen starts it again in the same folder.
  const leadTabs = () =>
    page.evaluate(
      (ws) =>
        (window.__store!.getState().unifiedTabsByWorktree[ws] ?? []).filter(
          (t) => t.contentType === 'terminal'
        ).length,
      lead.workspaceId as string
    )
  await backend(page, 'archiveProject', '语音评估')
  await page.waitForTimeout(1500)
  note('archive', { record: state().projects['语音评估'], tabs: await leadTabs() })
  expect(state().projects['语音评估'].archived).toBe(true)
  expect(await leadTabs()).toBe(0)
  expect(fs.existsSync(path.join(project, 'AGENTS.md'))).toBe(true)
  await backend(page, 'reopenProject', '语音评估')
  note('reopen', { record: state().projects['语音评估'], tabs: await leadTabs() })
  expect(state().projects['语音评估'].archived).toBe(false)
  expect(state().projects['语音评估'].terminal).toMatch(/^term_/)
  expect(await leadTabs()).toBe(1)

  // 8. Reading the Home repo back fills the page store from the files and state.json alone.
  await backend(page, 'loadHome')
  const loaded = await page.evaluate(() => {
    const s = (window as unknown as { __passeroHome: Probe }).__passeroHome.store.getState()
    return { router: s.router, projects: s.projects }
  })
  note('loadHome', loaded)
  expect(JSON.stringify(loaded.projects)).toContain('给语音链路做一次可重复的评估。')
  expect(JSON.stringify(loaded.router)).toContain(state().router.workspaceId)

  await page.waitForTimeout(3000)
  note('logs', logs())
  await capture(page, { path: path.join(SHOT_DIR, 'home-backend-project.png') })
  fs.writeFileSync(path.join(logDir, 'stop'), '')
})
