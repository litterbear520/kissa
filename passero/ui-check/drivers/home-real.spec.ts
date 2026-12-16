import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, type Page } from '@stablyai/playwright-test'
import { test } from './fixture'
import { waitForActiveWorktree } from '../../../tests/e2e/desktop/renderer-probes/store'
import { capture } from './capture'

// One round of Router → Project → Lead → Worker → question → answer → review → resolved with a real agent family.
// HRP_FAMILY names it; the app's HOME is the disposable profile, so each agent runs through a wrapper with the real
// HOME for its login, and `orca` in its terminals is the test build's CLI (proved before any agent starts).
type Family = 'claude' | 'codex' | 'antigravity'
const FAMILY: Family =
  (['claude', 'codex', 'antigravity'] as const).find((f) => f === process.env.HRP_FAMILY) ??
  'claude'
const AGENT_NAME: Record<Family, string> = {
  claude: 'Claude',
  codex: 'Codex',
  antigravity: 'Antigravity'
}
const REAL_HOME = os.homedir()
const TRUST_PROMPT = /Trust this folder\?[\s\S]*1\. Trust and continue|Do you trust/
// First-run screens that would take a typed request as their answer.
const BLOCKING =
  /safety check|trust this|Do you trust|Sign in|Log in|login required|Not logged in|authenticat/i
const SHOT_DIR = process.env.SHOT_DIR ?? path.join(os.tmpdir(), `shots-home-real-${FAMILY}`)
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-home-real-'))
const binDir = path.join(work, 'bin')
const logDir = path.join(work, 'log')
fs.mkdirSync(binDir)
fs.mkdirSync(logDir)
fs.mkdirSync(SHOT_DIR, { recursive: true })

// Claude asks whether to trust a new folder unless its real config says so, the way Orca grants it for its own
// HOME: under the config's lock, written aside and renamed in. Each key is logged so cleanup can take it out again.
const TRUST = `import fs from 'node:fs'
const [dir, file, log] = process.argv.slice(2)
const lock = file + '.lock'
for (let i = 0; ; i++) {
  try { fs.mkdirSync(lock); break } catch { if (i > 100) process.exit(1); await new Promise((r) => setTimeout(r, 100)) }
}
try {
  const config = JSON.parse(fs.readFileSync(file, 'utf8'))
  const projects = config.projects ?? {}
  if (projects[dir]?.hasTrustDialogAccepted !== true) {
    projects[dir] = { ...projects[dir], hasTrustDialogAccepted: true }
    const aside = file + '.hrp-real-' + process.pid
    fs.writeFileSync(aside, JSON.stringify({ ...config, projects }, null, 2), { mode: fs.statSync(file).mode & 0o777 })
    fs.renameSync(aside, file)
    fs.appendFileSync(log, dir + '\\n')
  }
} finally { fs.rmdirSync(lock) }
`
fs.writeFileSync(path.join(binDir, 'trust.mjs'), TRUST)
const trustStep = `"${process.execPath}" "${path.join(binDir, 'trust.mjs')}" "$(pwd -P)" "${path.join(REAL_HOME, '.claude.json')}" "${path.join(logDir, 'trusted.txt')}"`

// Logs names and paths only, never environment values that could hold a credential.
for (const [name, real] of [
  ['claude', path.join(REAL_HOME, '.local', 'bin', 'claude')],
  ['codex', path.join(REAL_HOME, '.local', 'bin', 'codex')],
  ['agy', path.join(REAL_HOME, '.local', 'bin', 'agy')]
]) {
  fs.writeFileSync(
    path.join(binDir, name),
    `#!/bin/sh
{ echo "--- $(date '+%H:%M:%S') ${name} pid=$$ pwd=$(pwd)"; echo "orca=$(command -v orca) ORCA_CLI_COMMAND=\${ORCA_CLI_COMMAND:-} ORCA_USER_DATA_PATH=\${ORCA_USER_DATA_PATH:-} CODEX_HOME=\${CODEX_HOME:-}"; printf 'arg: %s\\n' "$@" | cut -c1-200; } >> "${logDir}/agents.log"
export HOME="${REAL_HOME}"
${name === 'claude' ? `case " $* " in *" --version "*) ;; *) ${trustStep} ;; esac` : ''}
exec "${real}" "$@"
`,
    { mode: 0o755 }
  )
}

test.use({
  launchEnv: { PATH: [binDir, process.env.PATH ?? ''].join(path.delimiter) },
  orcaAppExtraArgs: ['--force-color-profile=srgb', '--force-device-scale-factor=1'],
  screenshot: 'off',
  trace: 'off'
})

const seen: Record<string, unknown> = {}
const started = Date.now()
const note = (key: string, value: unknown) => {
  seen[key] = value
  const at = `${Math.round((Date.now() - started) / 1000)}s`
  console.log(`[home-real ${FAMILY} ${at}] ${key}: ${String(JSON.stringify(value)).slice(0, 600)}`)
  fs.writeFileSync(path.join(SHOT_DIR, `evidence-${FAMILY}.json`), JSON.stringify(seen, null, 2))
}
const read = (p: string) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null)

async function until<T>(read: () => Promise<T | null | undefined>, ms: number): Promise<T | null> {
  const end = Date.now() + ms
  for (;;) {
    const v = await read().catch(() => null)
    if (v || Date.now() > end) {
      return v ?? null
    }
    await new Promise((r) => setTimeout(r, 3000))
  }
}

function gitRepo(dir: string, files: Record<string, string>): string {
  fs.mkdirSync(dir, { recursive: true })
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' })
  git('init', '-q', '-b', 'main')
  for (const [name, text] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name), text)
  }
  git('add', '.')
  git('-c', 'user.name=ui', '-c', 'user.email=ui@example.com', 'commit', '-qm', 'init')
  return fs.realpathSync(dir)
}

type Item = {
  id: string
  owner: string
  status: string
  title: string
  summary: string
  ask: { id?: string; options: { label: string }[]; picked: unknown } | null
}

async function backend(page: Page, fn: string, ...args: unknown[]): Promise<unknown> {
  return page.evaluate(
    async ({ fn, args }) => {
      const home: { backend: () => Promise<Record<string, (...a: unknown[]) => unknown>> } =
        Reflect.get(window, '__passeroHome')
      return (await home.backend())[fn](...args)
    },
    { fn, args }
  )
}
async function rpc<T = unknown>(page: Page, method: string, params: unknown): Promise<T> {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a test reads the host's own RPC results; each step checks the fields it uses.
  return (await backend(page, 'rpc', method, params)) as T
}
const go = (page: Page, route: unknown) =>
  page.evaluate((r) => {
    const home: { goHome: (r: unknown) => void } = Reflect.get(window, '__passeroHome')
    home.goHome(r)
  }, route)
const items = async (page: Page): Promise<Item[]> => {
  await backend(page, 'refreshItems')
  return page.evaluate(() => {
    const home: { store: { getState: () => { items: Record<string, Item> } } } = Reflect.get(
      window,
      '__passeroHome'
    )
    return Object.values(home.store.getState().items)
  })
}

let shots = 0
async function shot(page: Page, name: string): Promise<string> {
  await page.waitForTimeout(1200)
  await page
    .getByRole('button', { name: /^(不用了|No thanks)$/ })
    .click({ timeout: 300 })
    .catch(() => undefined)
  const file = path.join(SHOT_DIR, `${FAMILY}-${String(++shots).padStart(2, '0')}-${name}.png`)
  await capture(page, { path: file }, { keepTimes: true })
  return file
}

async function terminalText(page: Page, handle: string): Promise<string> {
  // The rendered screen: a full-screen agent's stream reads as fragments.
  const out = await rpc<{ terminal?: { tail?: string[]; text?: string } }>(page, 'terminal.read', {
    terminal: handle,
    screen: true
  })
  return out.terminal?.tail?.join('\n') ?? out.terminal?.text ?? JSON.stringify(out).slice(0, 4000)
}

async function workerTerminal(page: Page, dispatch: string): Promise<string | null> {
  const runs = await rpc<{ runs: { id: string }[] }>(page, 'orchestration.runList', {})
  for (const run of runs.runs) {
    const list = await rpc<{
      workers: { dispatchId: string; agentTerminalHandle: string | null }[]
    }>(page, 'orchestration.workerList', { run: run.id })
    const hit = list.workers.find((w) => w.dispatchId === dispatch)
    if (hit) {
      return hit.agentTerminalHandle
    }
  }
  return null
}

test(`home real ${FAMILY}`, async ({ orcaPage: page, electronApp }) => {
  test.setTimeout(60 * 60_000)
  await electronApp.evaluate(({ BrowserWindow }) => {
    for (const win of BrowserWindow.getAllWindows()) {
      win.setContentSize(1440, 900)
    }
  })
  const userData = await electronApp.evaluate(({ app }) => app.getPath('userData'))
  const worktreeId = await waitForActiveWorktree(page)
  await page.evaluate(async () => {
    await window.__store!.getState().updateSettings({
      uiLanguage: 'zh',
      theme: 'dark',
      agentDefaultSurface: 'terminal',
      terminalGpuAcceleration: 'off',
      agentPermissionDefault: 'full-access',
      agentLaunchChoices: {
        codex: { options: { serviceTier: 'fast' } },
        antigravity: { model: 'gemini-4-neon-high' }
      }
    })
  })
  note('setup', { family: FAMILY, userData, work, realHome: REAL_HOME })

  // Codex and Antigravity ask once per new folder whether to trust it, with trusting highlighted; a user presses
  // Enter. Every terminal of this app is checked, since Leads and Workers start while the driver waits elsewhere.
  const trusted: { handle: string; screen: string }[] = []
  const trustWatch = setInterval(() => {
    void (async () => {
      const rows = await rpc<{
        terminals: { handle: string }[]
      }>(page, 'terminal.list', { includePreview: false })
      for (const { handle } of rows.terminals) {
        const screen = await terminalText(page, handle).catch(() => '')
        // Once per terminal: the answered prompt can stay on a screen that does not clear.
        if (TRUST_PROMPT.test(screen) && !trusted.some((t) => t.handle === handle)) {
          trusted.push({ handle, screen: screen.slice(-800) })
          await rpc(page, 'terminal.send', { terminal: handle, enter: true })
          note('trustAccepted', trusted)
        }
      }
    })().catch(() => undefined)
  }, 4000)
  test
    .info()
    .attach('trust', { body: '' })
    .catch(() => undefined)

  // Isolation: a terminal of this app runs `orca` against this app's runtime, also from a login shell with the real HOME.
  const probeFile = path.join(logDir, 'probe.txt')
  const status = `orca status --json | grep -E '"(pid|runtimeId)"' | sort -u`
  const probe = `{ echo "PATH orca: $(command -v orca)"; echo "ORCA_CLI_COMMAND=$ORCA_CLI_COMMAND"; echo "ORCA_USER_DATA_PATH=$ORCA_USER_DATA_PATH"; ${status}; echo "--- real-HOME login shell"; HOME='${REAL_HOME}' zsh -lic 'echo "PATH orca: $(command -v orca)"; ${status.replaceAll("'", "'\\''")}'; echo PROBE-DONE; } > '${probeFile}' 2>&1`
  await rpc(page, 'terminal.create', { worktree: `id:${worktreeId}`, command: probe })
  const probed = await until(
    async () => (read(probeFile)?.includes('PROBE-DONE') ? read(probeFile) : null),
    60_000
  )
  const testPid = await electronApp.evaluate(() => process.pid)
  note('isolation', { probe: probed, testAppPid: testPid })
  expect(probed).toContain(`ORCA_USER_DATA_PATH=${userData}`)
  const realRuntimes = ['orca', 'passero'].map((app) => {
    const file = path.join(REAL_HOME, 'Library', 'Application Support', app, 'orca-runtime.json')
    const meta: { pid?: number; runtimeId?: string } = JSON.parse(read(file) ?? '{}')
    return { app, pid: meta.pid ?? null, runtimeId: meta.runtimeId ?? null }
  })
  note('realRuntimes', realRuntimes)
  for (const real of realRuntimes) {
    if (real.runtimeId) {
      expect(probed).not.toContain(real.runtimeId)
    }
  }

  const hello = gitRepo(path.join(work, 'repos', 'hello'), { 'README.md': 'hello\n' })
  const homeRepo = gitRepo(path.join(work, 'repos', 'home'), { 'README.md': '# home\n' })
  await page.evaluate(
    async (paths) => {
      for (const p of paths) {
        await window.api.repos.add({ path: p })
      }
      await window.__store!.getState().fetchRepos({ runtimeEnvironmentId: null })
    },
    [hello, homeRepo]
  )
  const state = () => JSON.parse(read(path.join(homeRepo, '.passero', 'state.json')) ?? '{}')

  // 建 Home: the Router setup page, this family as the Router, in a terminal.
  await go(page, { kind: 'router' })
  await page.getByRole('button', { name: 'home', exact: true }).click()
  await page.locator('[data-hp="agent"]').filter({ hasText: AGENT_NAME[FAMILY] }).click()
  await shot(page, 'setup-page')
  await page.getByRole('button', { name: /^(启动 Router|Start the Router)$/ }).click()
  const router = await until(async () => (state().router?.address ? state().router : null), 180_000)
  note('router', { record: router, agents: read(path.join(work, 'log', 'agents.log')) })
  expect(router?.address).toMatch(/^term_/)
  // The Router has greeted and waits: its screen, less clocks and spinners, stays the same between two reads.
  let last = ''
  const asked0 = Date.now()
  const quiet = (text: string) =>
    text.replace(/[0-9]|[^\x20-\x7e\u3000-\u9fff\uff00-\uffef\n]/g, '')
  const greeted = await until(async () => {
    const text = await terminalText(page, router.address)
    fs.writeFileSync(path.join(logDir, 'router-screen.txt'), text)
    // A live clock the filter misses would never settle; two minutes of a long screen is taken as done.
    const settled =
      text.length > 200 &&
      !TRUST_PROMPT.test(text) &&
      (quiet(text) === last || Date.now() - asked0 > 120_000)
    last = quiet(text)
    return settled ? text : null
  }, 180_000)
  expect(greeted, read(path.join(logDir, 'router-screen.txt')) ?? '').toBeTruthy()
  note('routerGreeting', greeted!.slice(-1500))
  expect(greeted).not.toMatch(BLOCKING)
  await shot(page, 'router-page')

  // Router 开 Project: typed into the Router's terminal as the user would.
  const name = `hello-${FAMILY}`
  const request = [
    `请开一个 Project，名字叫 ${name}，它用 hello 仓库（${hello}）。`,
    `开好以后把这件事交给它的 Lead：开一个 Worker，把 hello 仓库 README.md 里唯一的一行 hello 改成 hi 或 hey。`,
    'Worker 动手前先用 orca orchestration ask 问我选哪个词，只给两个选项 hi 和 hey；我会在 Passero 的卡片里选，Lead 不要替我回答。',
    'Worker 改完、在它自己的分支上提交，就算做完；这次提交我现在就同意，不用再问我。'
  ].join('')
  await rpc(page, 'terminal.send', {
    terminal: router.address,
    text: request,
    enter: true,
    agentPrompt: true
  })
  note('typedToRouter', request)
  const project = await until(
    async () => (state().projects?.[name]?.address ? state().projects[name] : null),
    15 * 60_000
  )
  const projectDir = path.join(homeRepo, 'projects', name)
  note('projectOpened', {
    record: project,
    agentsMd: read(path.join(projectDir, 'AGENTS.md')),
    routerTerminal: (await terminalText(page, router.address)).slice(-2500)
  })
  expect(project?.address).toMatch(/^term_/)
  expect(project?.workspaceId).toMatch(/^folder:/)
  await go(page, { kind: 'project', id: name })
  await shot(page, 'project-lead')

  // Lead 开 Worker → Worker 提问.
  const asked = await until(
    async () =>
      (await items(page)).find(
        (i) => i.owner === `project:${name}` && i.status === 'decide' && i.ask
      ),
    25 * 60_000
  )
  note('workerAsked', {
    item: asked,
    leadTerminal: (await terminalText(page, project.address)).slice(-2500),
    agents: read(path.join(logDir, 'agents.log'))
  })
  expect(asked?.ask?.options.map((o) => o.label).sort()).toEqual(['hey', 'hi'])
  const id = asked!.id
  note('workerShow', await rpc(page, 'orchestration.workerShow', { dispatch: id }))

  // A user who takes a while: the Lead holds the question for them, and once it has stopped the card is still open.
  type Mail = { id: string; thread_id?: string | null; subject: string; body: string }
  const askId = asked!.ask!.id
  const threaded = async () =>
    (await rpc<{ messages: Mail[] }>(page, 'orchestration.inbox', { limit: 100 })).messages.filter(
      (m) => m.thread_id === askId && m.id !== askId
    )
  const hold = await until(
    async () => (await threaded()).find((m) => m.subject === 'Asking the user'),
    5 * 60_000
  )
  await page.waitForTimeout(30_000)
  const stillOpen = (await items(page)).find((i) => i.id === id)
  note('heldForUser', { hold, threaded: await threaded(), item: stillOpen })
  expect(hold).toBeTruthy()
  expect(stillOpen?.status).toBe('decide')

  // 在界面上点答案: the decision card's option on the Project page.
  await go(page, { kind: 'project', id: name })
  await page.evaluate(() => window.__store!.getState().setRightSidebarOpen?.(true))
  await shot(page, 'decision-card')
  await page
    .locator('[data-hp="opt"]')
    .filter({ has: page.locator('[data-hp="t"]', { hasText: /^\s*hi\b/ }) })
    .first()
    .click({ timeout: 30_000 })
  note('clicked', { option: 'hi' })
  await shot(page, 'answer-sent')

  // The answer reached the Worker: the reply in its mail, threaded under its question, then its own screen.
  const reply = await until(
    async () => (await threaded()).find((m) => /^\s*hi\b/.test(m.body)),
    120_000
  )
  const workerHandle = await workerTerminal(page, id)
  await page.waitForTimeout(20_000)
  note('answerReachedWorker', {
    reply,
    workerHandle,
    workerScreen: workerHandle ? (await terminalText(page, workerHandle)).slice(-2500) : null
  })
  expect(reply?.body).toMatch(/\bhi\b/)

  // Worker 交活 → 等你验收. A further question the agent's own rules make it ask is answered on its card too,
  // with the option it recommends.
  const further: { ask: NonNullable<Item['ask']>; picked: string }[] = []
  const review = await until(async () => {
    const item = (await items(page)).find((i) => i.id === id)
    if (
      item?.status === 'decide' &&
      item.ask?.id &&
      item.ask.id !== askId &&
      item.ask.picked === null
    ) {
      if (!further.some((f) => f.ask.id === item.ask!.id)) {
        await go(page, { kind: 'project', id: name })
        await shot(page, 'further-question')
        const options = page.locator('[data-hp="opt"]')
        const recommended = options.filter({ has: page.locator('[data-hp="rec"]') }).first()
        const target = (await recommended.count()) > 0 ? recommended : options.first()
        const picked = (await target.locator('[data-hp="t"]').textContent()) ?? ''
        await target.click({ timeout: 30_000 })
        further.push({ ask: item.ask, picked })
        note('furtherQuestions', further)
      }
      return null
    }
    return item?.status === 'review' ? item : null
  }, 25 * 60_000)
  note('review', { item: review, mail: await rpc(page, 'orchestration.inbox', { limit: 30 }) })
  expect(review?.status).toBe('review')
  await shot(page, 'review')

  // 点已解决: the row's ⋯ menu on the Project page.
  await go(page, { kind: 'project', id: name })
  let clickedResolve = false
  try {
    const row = page.locator(`[data-hp="it"][data-item="${id}"]`).first()
    await row.hover({ timeout: 10_000 })
    await row.getByRole('button', { name: /^(更多|More)$/ }).click({ timeout: 10_000 })
    await page.getByRole('menuitem', { name: /^(解决|Resolve)$/ }).click({ timeout: 10_000 })
    clickedResolve = true
  } catch (error) {
    note('resolveClickFailed', String(error))
  }
  const resolved = await until(
    async () => (state().resolved?.[id] ? state().resolved[id] : null),
    60_000
  )
  note('resolved', { clickedResolve, entry: { [id]: resolved } })
  expect(resolved).toBeTruthy()
  await shot(page, 'resolved')
  clearInterval(trustWatch)
})
