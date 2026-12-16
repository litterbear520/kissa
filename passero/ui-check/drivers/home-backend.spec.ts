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

// Runs the SessionStart hook Orca gives Claude, as a real Claude would, so the pane has an agent id.
const PUBLISH = `publish_session() {
  plugin="\${ORCA_CLAUDE_HOOK_PLUGIN_DIR:-}"
  [ -n "$plugin" ] && [ -r "$plugin/hooks/hooks.json" ] || { echo "no plugin" > "$LOG/publish-$id.log"; return 0; }
  hook=$(node -e 'const h=require(process.argv[1]).hooks?.SessionStart?.[0]?.hooks?.[0]?.command; if (h) process.stdout.write(h)' "$plugin/hooks/hooks.json")
  [ -n "$hook" ] || { echo "no SessionStart hook" > "$LOG/publish-$id.log"; return 0; }
  sid=$(node -e 'process.stdout.write(crypto.randomUUID())')
  : > "$LOG/transcript-$sid.jsonl"
  printf '{"session_id":"%s","transcript_path":"%s","cwd":"%s","hook_event_name":"SessionStart","source":"startup"}' "$sid" "$LOG/transcript-$sid.jsonl" "$(pwd)" |
    CLAUDE_PLUGIN_ROOT="$plugin" sh -c "$hook" > "$LOG/publish-$id.log" 2>&1
  echo "session $sid exit $?" >> "$LOG/publish-$id.log"
}`

stub(
  'claude',
  `${PUBLISH}
id=$$
echo "pwd: $(pwd)" > "$LOG/claude-$id.log"
printf '%s\\n' "$@" > "$LOG/claude-$id-args.log"
echo "你好，我在 $(basename "$(pwd)")。"
printf '\\033[?2004h\\033]7501;state=idle:app=claude\\007'
case "$(pwd)" in
  */projects/*)
    if [ ! -e "$LOG/quiet" ]; then
      # Names only: the driver logs no environment values.
      env | grep '^ORCA_' | cut -d= -f1 | sort > "$LOG/claude-$id-env-names.log"
      publish_session
      repo=$(sed -n 's/^- [^：]*：\\(\\/[^。]*\\)。.*/\\1/p' AGENTS.md | head -1)
      orca_cli orchestration worker-start --spec "选评估数据集，要用户拿主意时照 Worker 的话提问" --task-title "选评估用哪个数据集" --agent codex --worktree new-top-level --repo "path:$repo" --json > "$LOG/worker-start.json" 2>&1 &
    fi
    ;;
esac
while [ ! -e "$LOG/stop" ]; do IFS= read -r -t 2 line && echo "$line" >> "$LOG/claude-$id-wakes.log"; done`
)

stub(
  'codex',
  `id=$$
echo "pwd: $(pwd)" > "$LOG/codex-$id.log"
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
until [ -e "$LOG/again" ] || [ -e "$LOG/stop" ]; do sleep 2; done
[ -e "$LOG/stop" ] || orca_cli orchestration ask --question "报告发给谁？" --options "甲,乙" --wait --timeout-ms 600000 --json > "$LOG/again-$id.json" 2>&1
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

type Ask = {
  options: { label: string }[]
  recommended: number | null
  picked: unknown
  id?: string
}
type Item = { id: string; owner: string; status: string; summary: string; ask: Ask | null }
type Project = {
  id: string
  name: string
  archived: boolean
  instructions: string
  lead: Record<string, unknown>
}
type Probe = {
  openHomeSettings: (section: string, projectId: string | null) => void
  backend: () => Promise<Record<string, (...args: unknown[]) => unknown>>
  store: {
    getState: () => {
      items: Record<string, Item>
      router: { session: unknown } | null
      projects: Project[]
    }
  }
  actions: {
    pick: (id: string, option: number) => void
    moveToProject: (id: string, project: string) => void
    requestDelete: (id: string) => void
    resolve: (ids: string[]) => void
    reopen: (id: string) => void
    updateProject: (id: string, patch: Record<string, unknown>) => void
    removeProject: (id: string) => void
  }
}

const probeOf = (page: Page) =>
  page.evaluateHandle((): Probe => Reflect.get(window, '__passeroHome'))

async function backend(page: Page, fn: string, ...args: unknown[]): Promise<unknown> {
  const probe = await probeOf(page)
  return probe.evaluate(async (p, { fn, args }) => (await p.backend())[fn](...args), { fn, args })
}

/** The backend call's error message, or null when it succeeded. */
async function failure(page: Page, fn: string, ...args: unknown[]): Promise<string | null> {
  const probe = await probeOf(page)
  return probe.evaluate(
    async (p, { fn, args }) => {
      try {
        await (await p.backend())[fn](...args)
        return null
      } catch (error) {
        return error instanceof Error ? error.message : String(error)
      }
    },
    { fn, args }
  )
}

type Act =
  | { kind: 'pick'; id: string; option: number }
  | { kind: 'move'; id: string; to: string }
  | { kind: 'resolve' | 'reopen' | 'remove'; id: string }
  | { kind: 'update'; id: string; patch: Record<string, unknown> }

async function act(page: Page, a: Act): Promise<void> {
  const probe = await probeOf(page)
  await probe.evaluate((p, a) => {
    if (a.kind === 'pick') {
      p.actions.pick(a.id, a.option)
    } else if (a.kind === 'resolve') {
      p.actions.resolve([a.id])
    } else if (a.kind === 'reopen') {
      p.actions.reopen(a.id)
    } else if (a.kind === 'remove') {
      p.actions.requestDelete(a.id)
    } else if (a.kind === 'move') {
      p.actions.moveToProject(a.id, a.to)
    } else {
      p.actions.updateProject(a.id, a.patch)
    }
  }, a)
}

const homeState = async (page: Page) =>
  (await probeOf(page)).evaluate((p) => {
    const s = p.store.getState()
    return { router: s.router, projects: s.projects }
  })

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
    })
  })
  const app = gitRepo(path.join(work, 'repos', 'cst-ros'))
  // An older Passero's CLAUDE.md pointer goes; one the user wrote above the Home is named.
  const home = gitRepo(path.join(work, 'repos', 'home'), {
    'AGENTS.md': '# 我的 Home\n\n自己写的规则。\n',
    'CLAUDE.md': '@AGENTS.md\n'
  })
  fs.writeFileSync(path.join(work, 'repos', 'CLAUDE.md'), '# 上面的规则\n')
  const [appRepoId, appPath] = await page.evaluate(async (p) => {
    const added = await window.api.repos.add({ path: p })
    await window.__store!.getState().fetchRepos({ runtimeEnvironmentId: null })
    return 'repo' in added ? [added.repo.id, added.repo.path] : [added.error, '']
  }, app)
  const state = () => JSON.parse(read(path.join(home, '.passero', 'state.json')) ?? '{}')

  const terminal = { model: null, effort: null, surface: 'terminal' }
  const setup = {
    repo: { kind: 'existing', repoId: '', path: home },
    agent: 'claude',
    surface: 'terminal',
    worker: { agent: 'codex', ...terminal }
  }
  // 6: a Router that does not start leaves the setup page and its error, and the same setup can run again.
  const badSetup = await failure(page, 'setupHome', { ...setup, agent: 'not-an-agent' })
  note('setupFailed', { error: badSetup, router: (await homeState(page)).router })
  expect(badSetup).toContain('not-an-agent')
  expect((await homeState(page)).router?.session ?? null).toBeNull()
  await backend(page, 'setupHome', setup)
  const homeAgents = read(path.join(home, 'AGENTS.md'))
  note('setupHome', {
    homeAgents,
    routerAgents: read(path.join(home, 'router', 'AGENTS.md')),
    gitignore: read(path.join(home, '.gitignore')),
    state: state()
  })
  expect(homeAgents).toContain('自己写的规则。')
  expect(homeAgents).toContain('## 其他仓库')
  // Pointers name the repo by path, in the blog's form; Orca's per-machine ids stay out of tracked files.
  expect(homeAgents).toContain(`- cst-ros：${appPath}。`)
  expect(homeAgents).not.toContain(appRepoId)
  expect(read(path.join(home, 'CLAUDE.md'))).toBeNull()
  // Shared skills live in .agents/skills; .claude/skills links there.
  const skillsLink = path.join(home, '.claude', 'skills')
  expect(fs.lstatSync(skillsLink).isSymbolicLink()).toBe(true)
  expect(fs.readlinkSync(skillsLink)).toBe(path.join('..', '.agents', 'skills'))
  expect(fs.statSync(path.join(home, '.agents', 'skills')).isDirectory()).toBe(true)
  const toasts = async () =>
    (await page.locator('[data-sonner-toast]').allTextContents()).join('\n')
  const aboveNoted = await until(
    async () => ((await toasts()).includes(`${path.basename(work)}/repos/CLAUDE.md`) ? true : null),
    10_000
  )
  const oldClaude = await until(
    async () => ((await toasts()).includes('2.1.277') ? true : null),
    10_000
  )
  note('notices', { toasts: await toasts() })
  expect(aboveNoted).toBe(true)
  expect(oldClaude).toBe(true)
  expect(read(path.join(home, 'router', 'AGENTS.md'))).toContain('## Router 的角色')
  expect(read(path.join(home, 'router', 'CLAUDE.md'))).toBeNull()
  expect(read(path.join(home, 'router', 'memory', 'MEMORY.md'))).not.toBeNull()
  expect(read(path.join(home, '.gitignore'))).toContain('.passero/')
  expect(state().router.workspaceId).toMatch(/^folder:/)
  expect(state().router.at.kind).toBe('terminal')
  expect(state().router.address).toMatch(/^term_/)
  expect((await homeState(page)).router?.session).toBeTruthy()

  // 1: the session-scoped read a chat Lead's Workers come from answers the renderer.
  note(
    'sessionWorkers',
    await failure(page, 'rpc', 'orchestration.sessionWorkers', {
      session: '00000000-0000-4000-8000-000000000000'
    })
  )

  const name = '语音评估'
  await backend(page, 'createProject', {
    name,
    glyph: { icon: 'wave', color: '#4fb67a' },
    goal: '给语音链路做一次可重复的评估。',
    instructions: '评估脚本放 tools/eval/。',
    repos: [appRepoId],
    lead: { agent: 'claude', ...terminal },
    worker: { agent: 'codex', ...terminal }
  })
  const project = path.join(home, 'projects', name)
  const projectAgents = read(path.join(project, 'AGENTS.md'))
  for (const heading of ['## 目标', '## 说明', '## 仓库', '## Lead 的角色']) {
    expect(projectAgents).toContain(heading)
  }
  expect(projectAgents).toContain(`- cst-ros：${appPath}。`)
  expect(projectAgents).not.toContain(appRepoId)
  expect(projectAgents).toContain('<!-- passero:goal -->')
  expect(read(path.join(project, 'CLAUDE.md'))).toBeNull()
  expect(fs.existsSync(path.join(project, 'memory', 'MEMORY.md'))).toBe(true)
  expect(fs.existsSync(path.join(project, 'files'))).toBe(true)
  // The Lead starts after the folder and record exist.
  const lead = await until(async () => {
    const rec = state().projects[name]
    return rec?.at?.handle ? rec : null
  }, 60_000)
  note('createProject', { projectAgents, state: state() })
  expect(lead?.workspaceId).not.toBe(state().router.workspaceId)
  expect(lead?.at.handle).toMatch(/^term_/)
  // 19: a second Project of the same name, in any case, is refused.
  const twice = await failure(page, 'createProject', {
    name,
    glyph: { icon: 'wave', color: '#4fb67a' },
    goal: '',
    repos: [],
    lead: { agent: 'claude', ...terminal },
    worker: { agent: 'codex', ...terminal }
  })
  note('sameName', twice)
  expect(twice).toContain(name)

  const items = async (): Promise<Item[]> => {
    await backend(page, 'refreshItems')
    return (await probeOf(page)).evaluate((p) => Object.values(p.store.getState().items))
  }
  const asked = await until(
    async () => (await items()).find((i) => i.status === 'decide' && i.ask),
    150_000
  )
  note('decide', {
    item: asked,
    logs: logs(),
    runs: await backend(page, 'rpc', 'orchestration.runList', {})
  })
  expect(asked?.owner).toBe(`project:${name}`)
  expect(asked?.ask?.options.map((o) => o.label)).toEqual(['内部录音', 'AISHELL-3'])
  expect(asked?.ask?.recommended).toBe(1)
  expect(asked?.ask?.id).toMatch(/^msg_/)
  const id = asked!.id

  // Whether Orca's session-keyed projection answers for a terminal Lead, as its Worker was recorded.
  const field = async (method: string, params: unknown, ...keys: string[]): Promise<unknown> => {
    let value = await backend(page, 'rpc', method, params)
    for (const key of keys) {
      value = typeof value === 'object' && value !== null ? Reflect.get(value, key) : undefined
    }
    return value
  }
  const text = (v: unknown): string | null => (typeof v === 'string' ? v : null)
  const taskId = text(
    await field('orchestration.workerShow', { dispatch: id }, 'dispatch', 'taskId')
  )
  const agentId = text(
    await field(
      'terminal.agentId',
      { paneKey: lead!.at.pane, worktreeId: lead!.workspaceId },
      'orcaSessionId'
    )
  )
  const session = agentId?.replace(/^orca_session_id:/, '') ?? null
  note('terminalLeadSession', {
    publish: Object.fromEntries(
      Object.entries(logs()).filter(([f]) => f.startsWith('publish-') || f.includes('env-names'))
    ),
    agentId,
    dispatch: taskId
      ? await field('orchestration.dispatchShow', { task: taskId }, 'dispatch')
      : null,
    sessionWorkers: session
      ? await backend(page, 'rpc', 'orchestration.sessionWorkers', { session })
      : null
  })

  await act(page, { kind: 'pick', id, option: 1 })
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

  const mail = await backend(page, 'rpc', 'orchestration.inbox', { limit: 30 })
  note('mail', mail)
  expect(JSON.stringify(mail)).toContain(
    '"subject":"用户替你回答了 Worker「选评估用哪个数据集」：AISHELL-3"'
  )

  await act(page, { kind: 'resolve', id })
  await page.waitForTimeout(1500)
  expect((await items()).find((i) => i.id === id)?.status).toBe('done')
  await until(async () => (state().resolved[id] ? true : null), 10_000)
  expect(state().resolved[id].seen).toEqual({ question: null, settledAt: expect.any(Number) })
  await act(page, { kind: 'reopen', id })
  await page.waitForTimeout(1500)
  expect((await items()).find((i) => i.id === id)?.status).toBe('review')
  expect(state().resolved[id]).toBeUndefined()

  // 13 and 15: a new question after the user resolved the Worker brings it back with that question's own card.
  await act(page, { kind: 'resolve', id })
  await page.waitForTimeout(1500)
  expect((await items()).find((i) => i.id === id)?.status).toBe('done')
  fs.writeFileSync(path.join(logDir, 'again'), '')
  const again = await until(
    async () =>
      (await items()).find(
        (i) => i.id === id && i.status === 'decide' && i.ask?.id !== asked?.ask?.id
      ),
    90_000
  )
  note('askedAgain', { item: again, resolved: state().resolved })
  expect(again?.ask?.options.map((o) => o.label)).toEqual(['甲', '乙'])
  await until(async () => (state().resolved[id] === undefined ? true : null), 10_000)
  expect(state().resolved[id]).toBeUndefined()
  await act(page, { kind: 'pick', id, option: 0 })
  const second = await until(async () => {
    const file = fs.readdirSync(logDir).find((n) => n.startsWith('again-'))
    const text = file ? read(path.join(logDir, file)) : null
    return text?.includes('"answer"') ? text : null
  }, 90_000)
  note('answeredAgain', second)
  expect(second).toContain('"answer":"甲"')

  // 8 and 10, R2 #2: settings edits land in the files they come from, field by field, keeping an edit made outside.
  fs.writeFileSync(path.join(logDir, 'quiet'), '')
  const agentsPath = path.join(project, 'AGENTS.md')
  fs.writeFileSync(
    agentsPath,
    `${read(agentsPath)!.replace('给语音链路做一次可重复的评估。', '外面改过的目标')}\n## 我的笔记\n\n别动我\n`
  )
  const instructions = '评估脚本放 tools/eval2/。\n## 注意\n别删数据。'
  await act(page, {
    kind: 'update',
    id: name,
    patch: {
      name: '语音评估二期',
      instructions,
      memory: ['评估用 AISHELL-3'],
      worker: { agent: 'claude', ...terminal }
    }
  })
  const edited = await until(async () => {
    const text = read(path.join(project, 'AGENTS.md'))
    return text?.includes('tools/eval2/') ? text : null
  }, 10_000)
  note('settings', {
    agents: edited,
    memory: read(path.join(project, 'memory', 'MEMORY.md')),
    worker: state().projects[name].worker
  })
  expect(edited).toContain('# 语音评估二期')
  expect(edited).toContain('外面改过的目标')
  expect(edited).toContain('## 我的笔记\n\n别动我')
  expect(edited).toContain('## 注意\n别删数据。')
  expect(edited).toContain('Project「语音评估二期」')
  expect(edited).toMatch(/worker-start[^\n]*--agent claude/)
  expect(read(path.join(project, 'memory', 'MEMORY.md'))).toContain('- 评估用 AISHELL-3')
  expect(state().projects[name].worker.agent).toBe('claude')

  // 5: the Lead is the tab its launch opened; archive closes that tab only, and a missing Lead tab is never swapped for another.
  const tabsOf = () =>
    page.evaluate(
      (ws) =>
        (window.__store!.getState().unifiedTabsByWorktree[ws] ?? [])
          .filter((t) => t.contentType === 'terminal' || t.contentType === 'agent-session')
          .map((t) => t.id),
      String(lead!.workspaceId)
    )
  await page.evaluate((ws) => {
    window.__store!.getState().createTab(ws, undefined, undefined, { id: 'user-tab' })
  }, String(lead!.workspaceId))
  await until(async () => ((await tabsOf()).includes('user-tab') ? true : null), 10_000)
  await backend(page, 'archiveProject', name)
  await page.waitForTimeout(1500)
  note('archive', { record: state().projects[name], tabs: await tabsOf() })
  expect(state().projects[name].archived).toBe(true)
  expect(await tabsOf()).toEqual(['user-tab'])
  expect(fs.existsSync(path.join(project, 'AGENTS.md'))).toBe(true)
  // 12: archived, the Project keeps its Workers.
  const afterArchive = (await items()).find((i) => i.id === id)
  note('archivedItems', {
    item: afterArchive ?? null,
    runs: await backend(page, 'rpc', 'orchestration.runList', {}),
    record: state().projects[name]
  })
  expect(afterArchive?.owner).toBe(`project:${name}`)

  // 6: a reopen that fails keeps the record archived and offers a retry that works.
  await act(page, {
    kind: 'update',
    id: name,
    patch: { lead: { agent: 'not-an-agent', ...terminal } }
  })
  await page.waitForTimeout(800)
  const badReopen = await failure(page, 'reopenProject', name)
  const retry = page.locator('[data-sonner-toast]').getByRole('button', { name: '重试' })
  note('reopenFailed', {
    error: badReopen,
    record: state().projects[name],
    retryShown: await retry.isVisible().catch(() => false)
  })
  expect(badReopen).toContain('not-an-agent')
  expect(state().projects[name].archived).toBe(true)
  expect((await homeState(page)).projects.find((p) => p.id === name)?.archived).toBe(true)
  await expect(retry).toBeVisible()
  await act(page, { kind: 'update', id: name, patch: { lead: { agent: 'claude', ...terminal } } })
  await page.waitForTimeout(800)
  await retry.click()
  const reopened = await until(async () => {
    const rec = state().projects[name]
    return !rec.archived && rec.at?.handle ? rec : null
  }, 60_000)
  note('reopen', { record: reopened, tabs: await tabsOf() })
  const leadTab = (await tabsOf()).find((t) => t !== 'user-tab')
  expect((await tabsOf()).length).toBe(2)
  expect(leadTab).toBeTruthy()
  // 12: the Workers of the Lead before the archive stay with the Project.
  expect((await items()).find((i) => i.id === id)?.owner).toBe(`project:${name}`)

  await backend(page, 'loadHome')
  const loaded = await homeState(page)
  note('loadHome', loaded)
  expect(JSON.stringify(loaded.projects)).toContain('外面改过的目标')
  expect(loaded.projects.find((p) => p.id === name)?.name).toBe('语音评估二期')
  expect(loaded.projects.find((p) => p.id === name)?.instructions).toBe(instructions)
  expect(JSON.stringify(loaded.router)).toContain(state().router.workspaceId)

  // R2 #4: with its tab closed the Lead reads as stopped without a reload, and is not rebound to the user's terminal.
  await page.evaluate((tabId) => {
    window.__store!.getState().closeUnifiedTab(tabId)
  }, leadTab!)
  const closed = await until(async () => (state().projects[name].at === null ? true : null), 15_000)
  note('leadClosed', { record: state().projects[name], tabs: await tabsOf() })
  expect(closed).toBe(true)
  expect(state().projects[name].address).toBeNull()
  // The settings 环境 section's Restart starts it again, and Pause stops it.
  const settingsButton = async (owner: string | null, label: string) => {
    await (
      await probeOf(page)
    ).evaluate((p, o) => {
      p.openHomeSettings('advanced', o)
    }, owner)
    await page.getByRole('button', { name: label, exact: true }).click()
  }
  await settingsButton(name, '重启')
  const restarted = await until(async () => state().projects[name].at?.handle ?? null, 60_000)
  expect(restarted).toMatch(/^term_/)
  await settingsButton(name, '暂停')
  const paused = await until(async () => (state().projects[name].at === null ? true : null), 15_000)
  expect(paused).toBe(true)
  // The Router's own tab closed: the Router reads as stopped, and its Restart brings it back.
  const routerTabs = () =>
    page.evaluate(
      (ws) =>
        (window.__store!.getState().unifiedTabsByWorktree[ws] ?? [])
          .filter((t) => t.contentType === 'terminal')
          .map((t) => t.id),
      String(state().router.workspaceId)
    )
  for (const tab of await routerTabs()) {
    await page.evaluate((t) => window.__store!.getState().closeUnifiedTab(t), tab)
  }
  const routerGone = await until(async () => (state().router.at === null ? true : null), 15_000)
  note('routerClosed', { router: state().router, page: (await homeState(page)).router })
  expect(routerGone).toBe(true)
  await settingsButton(null, '重启')
  const routerBack = await until(async () => state().router.at?.handle ?? null, 60_000)
  expect(routerBack).toMatch(/^term_/)
  await page.keyboard.press('Escape')

  // 7: delete stops the Lead, moves the folder out of projects/ and forgets the record.
  await backend(page, 'createProject', {
    name: 'Scratch',
    glyph: { icon: 'box', color: '#3fb6a8' },
    goal: '',
    repos: [],
    lead: { agent: 'claude', ...terminal },
    worker: { agent: 'codex', ...terminal }
  })
  expect(
    await failure(page, 'createProject', {
      name: 'scratch',
      glyph: { icon: 'box', color: '#3fb6a8' },
      goal: '',
      repos: [],
      lead: { agent: 'claude', ...terminal },
      worker: { agent: 'codex', ...terminal }
    })
  ).toContain('scratch')
  await until(async () => (state().projects.Scratch?.at?.handle ? true : null), 60_000)
  const scratchWs = String(state().projects.Scratch.workspaceId)
  // R2 #5: a Worker moved to another Project stays there through refreshes.
  await act(page, { kind: 'move', id, to: 'Scratch' })
  await page.waitForTimeout(800)
  const movedOwner = (await items()).find((i) => i.id === id)?.owner
  note('moved', { owner: movedOwner, moved: state().moved })
  expect(movedOwner).toBe('project:Scratch')
  expect(state().moved[id]).toBe('Scratch')
  // R2 #1: unsaved editor text in the Project refuses the delete before anything changes.
  const fileId = await page.evaluate(
    ({ ws, file }) => {
      const s = window.__store!.getState()
      s.openFile({
        filePath: file,
        relativePath: 'AGENTS.md',
        worktreeId: ws,
        language: 'markdown',
        mode: 'edit'
      })
      const opened = window.__store!.getState().openFiles.find((f) => f.filePath === file)
      if (opened) {
        window.__store!.getState().markFileDirty(opened.id, true)
      }
      return opened?.id ?? null
    },
    { ws: scratchWs, file: path.join(home, 'projects', 'Scratch', 'AGENTS.md') }
  )
  await act(page, { kind: 'remove', id: 'Scratch' })
  await page.waitForTimeout(2000)
  note('deleteRefused', {
    fileId,
    folder: fs.existsSync(path.join(home, 'projects', 'Scratch')),
    record: Boolean(state().projects.Scratch),
    shown: (await homeState(page)).projects.map((p) => p.id)
  })
  expect(fileId).toBeTruthy()
  expect(fs.existsSync(path.join(home, 'projects', 'Scratch'))).toBe(true)
  expect(state().projects.Scratch).toBeTruthy()
  expect((await homeState(page)).projects.some((p) => p.id === 'Scratch')).toBe(true)
  await page.evaluate((f) => {
    const s = window.__store!.getState()
    s.markFileDirty(f, false)
    s.closeFile(f)
  }, fileId!)
  await act(page, { kind: 'remove', id: 'Scratch' })
  const deleted = await until(
    async () => (fs.existsSync(path.join(home, 'projects', 'Scratch')) ? null : true),
    20_000
  )
  const kept = fs.readdirSync(path.join(home, '.passero', 'deleted'))
  note('delete', { kept, record: Object.keys(state().projects) })
  expect(deleted).toBe(true)
  expect(kept.some((n) => n.startsWith('Scratch-'))).toBe(true)
  await until(async () => (state().projects.Scratch ? null : true), 10_000)
  expect(state().projects.Scratch).toBeUndefined()
  expect(
    await page.evaluate(
      (ws) => (window.__store!.getState().unifiedTabsByWorktree[ws] ?? []).length,
      scratchWs
    )
  ).toBe(0)
  expect(
    await page.evaluate(
      (ws) =>
        (window.__store!.getState().folderWorkspaces ?? []).some((w) => `folder:${w.id}` === ws),
      scratchWs
    )
  ).toBe(false)
  // The deleted Project's moved Workers go back to the Lead that started them.
  expect(state().moved[id]).toBeUndefined()
  expect((await items()).find((i) => i.id === id)?.owner).toBe(`project:${name}`)
  await backend(page, 'loadHome')
  expect((await homeState(page)).projects.map((p) => p.id)).toEqual([name])

  // 整理共用技能: one session at the Home's root, given the blog's prompt and what Passero knows.
  await (
    await probeOf(page)
  ).evaluate((p) => {
    p.openHomeSettings('general', null)
  })
  await page.getByRole('button', { name: '开始', exact: true }).click()
  const organizer = await until(async () => {
    const all = logs()
    const at = Object.entries(all).find(
      ([f, text]) => /^claude-\d+\.log$/.test(f) && text.trim().endsWith('/repos/home')
    )
    const args = at ? all[at[0].replace('.log', '-args.log')] : null
    return args?.includes('Passero 已知') ? args : null
  }, 30_000)
  note('organizeSkills', organizer)
  expect(organizer).toContain('和我一起搭一个 Home Repo')
  expect(organizer).toMatch(/Home Repo 在 \S*\/repos\/home。/)
  expect(organizer).toContain(`- cst-ros：${appPath}。`)

  await page.waitForTimeout(3000)
  note('logs', logs())
  await capture(page, { path: path.join(SHOT_DIR, 'home-backend-project.png') })
  fs.writeFileSync(path.join(logDir, 'stop'), '')
})
