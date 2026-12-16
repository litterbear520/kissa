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

stub(
  'claude',
  `id=$$
echo "pwd: $(pwd)" > "$LOG/claude-$id.log"
echo "你好，我在 $(basename "$(pwd)")。"
printf '\\033[?2004h\\033]7501;state=idle:app=claude\\007'
case "$(pwd)" in
  */projects/*)
    if [ ! -e "$LOG/quiet" ]; then
      repo=$(grep -o '仓库 id：[^）]*' AGENTS.md | head -1 | sed 's/仓库 id：//')
      orca_cli orchestration worker-start --spec "选评估数据集，要用户拿主意时照 Worker 的话提问" --task-title "选评估用哪个数据集" --agent codex --worktree new-top-level --repo "id:$repo" --json > "$LOG/worker-start.json" 2>&1 &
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
type Project = { id: string; name: string; archived: boolean; lead: Record<string, unknown> }
type Probe = {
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
      p.actions.removeProject(a.id)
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
  const home = gitRepo(path.join(work, 'repos', 'home'), {
    'AGENTS.md': '# 我的 Home\n\n自己写的规则。\n'
  })
  const appRepoId = await page.evaluate(async (p) => {
    const added = await window.api.repos.add({ path: p })
    await window.__store!.getState().fetchRepos({ runtimeEnvironmentId: null })
    return 'repo' in added ? added.repo.id : added.error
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
  expect(read(path.join(home, 'CLAUDE.md'))).toBe('@AGENTS.md\n')
  expect(read(path.join(home, 'router', 'AGENTS.md'))).toContain('## Router 的角色')
  expect(read(path.join(home, 'router', 'CLAUDE.md'))).toBe('@AGENTS.md\n')
  expect(read(path.join(home, 'router', 'memory', 'MEMORY.md'))).not.toBeNull()
  expect(read(path.join(home, '.gitignore'))).toContain('.passero/')
  expect(state().router.workspaceId).toMatch(/^folder:/)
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
  expect(projectAgents).toContain(`仓库 id：${appRepoId}`)
  expect(read(path.join(project, 'CLAUDE.md'))).toBe('@AGENTS.md\n')
  expect(fs.existsSync(path.join(project, 'memory', 'MEMORY.md'))).toBe(true)
  expect(fs.existsSync(path.join(project, 'files'))).toBe(true)
  // The Lead starts after the folder and record exist.
  const lead = await until(async () => {
    const rec = state().projects[name]
    return rec?.terminal ? rec : null
  }, 60_000)
  note('createProject', { projectAgents, state: state() })
  expect(lead?.workspaceId).not.toBe(state().router.workspaceId)
  expect(lead?.terminal).toMatch(/^term_/)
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
  expect(typeof state().resolved[id]).toBe('number')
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

  // 8 and 10: settings edits land in the files they come from.
  fs.writeFileSync(path.join(logDir, 'quiet'), '')
  await act(page, {
    kind: 'update',
    id: name,
    patch: {
      name: '语音评估二期',
      instructions: '评估脚本放 tools/eval2/。',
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
  expect(state().projects[name].tabId).not.toBe('user-tab')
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
    return !rec.archived && rec.terminal ? rec : null
  }, 60_000)
  note('reopen', { record: reopened, tabs: await tabsOf() })
  expect(reopened?.tabId).not.toBe('user-tab')
  expect((await tabsOf()).sort()).toEqual(['user-tab', reopened!.tabId].sort())
  // 12: the Workers of the Lead before the archive stay with the Project.
  expect((await items()).find((i) => i.id === id)?.owner).toBe(`project:${name}`)

  await backend(page, 'loadHome')
  const loaded = await homeState(page)
  note('loadHome', loaded)
  expect(JSON.stringify(loaded.projects)).toContain('给语音链路做一次可重复的评估。')
  expect(loaded.projects.find((p) => p.id === name)?.name).toBe('语音评估二期')
  expect(JSON.stringify(loaded.router)).toContain(state().router.workspaceId)

  // 5: with its tab closed, the Lead is gone; it is not rebound to the user's terminal.
  await page.evaluate((tabId) => {
    window.__store!.getState().closeUnifiedTab(tabId)
  }, reopened!.tabId)
  await page.waitForTimeout(1500)
  await backend(page, 'loadHome')
  note('leadClosed', { record: state().projects[name], tabs: await tabsOf() })
  expect(state().projects[name].tabId).toBeNull()
  expect(state().projects[name].address).toBeNull()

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
  await until(async () => (state().projects.Scratch?.terminal ? true : null), 60_000)
  const scratchWs = String(state().projects.Scratch.workspaceId)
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
  await backend(page, 'loadHome')
  expect((await homeState(page)).projects.map((p) => p.id)).toEqual([name])

  await page.waitForTimeout(3000)
  note('logs', logs())
  await capture(page, { path: path.join(SHOT_DIR, 'home-backend-project.png') })
  fs.writeFileSync(path.join(logDir, 'stop'), '')
})
