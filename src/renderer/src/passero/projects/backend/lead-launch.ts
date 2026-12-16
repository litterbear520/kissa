import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { editAgentPickerDraft } from '../../../../../shared/agent-launch/picker/agent-launch-picker'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'
import { isTuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent-config'
import {
  formatOrcaSessionAddress,
  isOrcaSessionId
} from '../../../../../shared/agent-session/identity/orca-session-address'
import type { OrchestrationPartyLocationResult } from '../../../../../shared/orchestration/orchestration-caller-status'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import { makePaneKey } from '../../../../../shared/workspace-layout/stable-pane-id'
import { startAgentTab, type AgentPick } from '../../home/new-chat-launch'
import type { LaunchConfig } from '../model'
import type { LeadAt, LeadRecord } from './home-record'

const LOCAL = { kind: 'local' } as const
const HOST: ExecutionHostId = LOCAL_EXECUTION_HOST_ID

export const rpc = <T>(method: string, params?: unknown): Promise<T> =>
  callRuntimeRpc<T>(LOCAL, method, params)

export async function homeGroupId(homePath: string): Promise<string> {
  const store = useAppStore.getState()
  const existing = store.projectGroups.find((g) => g.parentPath === homePath)
  if (existing) {
    return existing.id
  }
  const group = await window.api.projectGroups.create({ name: 'Home', parentPath: homePath })
  await store.fetchProjectGroups({ runtimeEnvironmentId: null })
  return group.id
}

export async function folderWorkspace(
  groupId: string,
  folderPath: string,
  name: string
): Promise<string> {
  const store = useAppStore.getState()
  const existing = selectFolderWorkspaces(store).find(
    (w) => w.folderPath === folderPath && !w.isArchived
  )
  if (existing) {
    return `folder:${existing.id}`
  }
  const created = await store.createFolderWorkspace(
    { projectGroupId: groupId, name, folderPath },
    { runtimeEnvironmentId: null }
  )
  if (!created) {
    throw new Error(`Could not open ${folderPath} as a workspace`)
  }
  return `folder:${created.folderWorkspace.id}`
}

function pickOf(agent: TuiAgent, launch: LaunchConfig): AgentPick {
  const draft = editAgentPickerDraft(
    { agent, surface: launch.surface, choices: {}, arguments: undefined },
    {
      ...(launch.model ? { model: launch.model } : {}),
      ...(launch.effort ? { options: { effort: launch.effort } } : {})
    }
  )
  return { agent, draft }
}

/** One terminal as the host lists it. */
export type TerminalRow = {
  handle: string
  worktreeId: string
  tabId: string
  leafId: string
  agentIdentity?: string
  exitCause?: unknown
}

export function paneOf(row: Pick<TerminalRow, 'tabId' | 'leafId'>): string | null {
  try {
    return makePaneKey(row.tabId, row.leafId)
  } catch {
    return null
  }
}

export async function listTerminals(): Promise<TerminalRow[]> {
  const listed = await rpc<{ terminals: TerminalRow[] }>('terminal.list', {
    includePreview: false
  })
  return listed.terminals
}

async function until<T>(read: () => Promise<T | null>, ms = 20_000): Promise<T | null> {
  const end = Date.now() + ms
  for (;;) {
    const value = await read().catch(() => null)
    if (value !== null || Date.now() > end) {
      return value
    }
    await new Promise((r) => setTimeout(r, 300))
  }
}

export type LeadStart = { at: LeadAt; address: string }

/** The first Claude Code that reads every AGENTS.md up to the repo root without a CLAUDE.md. */
export const CLAUDE_READS_AGENTS_MD = '2.1.277'

export function olderThan(version: string, than: string): boolean {
  const a = version.split('.').map(Number)
  const b = than.split('.').map(Number)
  for (let i = 0; i < b.length; i++) {
    if ((a[i] ?? 0) !== b[i]) {
      return (a[i] ?? 0) < (b[i] ?? 0)
    }
  }
  return false
}

let claudeChecked: Promise<void> | null = null

/** Says once a session when the installed Claude Code is too old to read the Home's AGENTS.md. */
function checkClaudeVersion(): void {
  claudeChecked ??= (async () => {
    const version = await window.api.passeroHome?.agentVersion('claude').catch(() => null)
    if (version && olderThan(version, CLAUDE_READS_AGENTS_MD)) {
      toast.warning(
        translate(
          'passero.homeBackend.claudeOld',
          'Claude Code {{version}} is older than {{min}}; please upgrade',
          {
            version,
            min: CLAUDE_READS_AGENTS_MD
          }
        ),
        { id: 'passero-claude-old', duration: Number.POSITIVE_INFINITY, closeButton: true }
      )
    }
  })()
}

/** A terminal Lead is mailed at the session its agent published, else at its terminal. */
async function terminalStart(worktreeId: string, row: TerminalRow): Promise<LeadStart> {
  const pane = paneOf(row)
  const agentId = pane
    ? await rpc<{ orcaSessionId: string | null }>('terminal.agentId', {
        paneKey: pane,
        worktreeId
      }).catch(() => null)
    : null
  return {
    at: { kind: 'terminal', handle: row.handle, pane },
    address: agentId?.orcaSessionId ?? row.handle
  }
}

function chatStart(session: string): LeadStart {
  if (!isOrcaSessionId(session)) {
    throw new Error(`${session} is not an Orca session`)
  }
  return { at: { kind: 'chat', session }, address: formatOrcaSessionAddress(session) }
}

/** Starts a Lead and returns where the host runs it: the terminal its launch opened, or the chat the
 *  host admitted. A chat the host declined runs in the terminal it opened instead. */
export async function launchLead(
  worktreeId: string,
  launch: LaunchConfig,
  prompt: string
): Promise<LeadStart> {
  const agent = launch.agent
  if (!isTuiAgent(agent)) {
    throw new Error(`${agent} is not an agent Orca can start`)
  }
  if (agent === 'claude') {
    checkClaudeVersion()
  }
  const inWorkspace = async () =>
    (await listTerminals()).filter((row) => row.worktreeId === worktreeId)
  const before = new Set((await inWorkspace().catch(() => [])).map((row) => row.handle))
  const started = await startAgentTab(
    { worktreeId, hostId: HOST },
    {
      kind: 'agent',
      agent,
      surface: launch.surface,
      prompt,
      executionHostId: undefined,
      pick: pickOf(agent, launch)
    }
  )
  const failed = new Error(`${launch.agent} did not start`)
  if (!started.launched) {
    throw failed
  }
  const settled = started.settlement ? await started.settlement : null
  if (settled?.kind === 'structured' || settled?.kind === 'visibility-unknown') {
    return chatStart(settled.sessionId)
  }
  if (settled && settled.kind !== 'terminal') {
    throw failed
  }
  // The launch's own tab; a declined chat names its chat tab, so then the one terminal it added.
  const tabId = settled ? undefined : started.tabId
  const tab = tabId
    ? useAppStore
        .getState()
        .unifiedTabsByWorktree[worktreeId]?.find((t) => t.id === tabId || t.entityId === tabId)
    : undefined
  const row = await until(async () => {
    const rows = await inWorkspace()
    const opened = tabId
      ? rows.filter((r) => r.tabId === tabId || (tab && r.tabId === tab.entityId))
      : rows.filter((r) => !before.has(r.handle))
    return opened.length === 1 ? opened[0] : null
  })
  if (!row) {
    throw failed
  }
  return terminalStart(worktreeId, row)
}

/** Where the Lead runs now: a terminal by its handle, by its pane once Orca issued the handle again,
 *  or as the only terminal in its workspace running its agent (Orca restored it, or the record lost or
 *  never had the pane); a chat by its session's live successor. Undefined when the host cannot tell,
 *  null when it does not run. */
export async function locateLead(
  lead: Pick<LeadRecord, 'workspaceId' | 'launch' | 'at' | 'address'>,
  rows: readonly TerminalRow[]
): Promise<LeadStart | null | undefined> {
  const at = lead.at
  if (at?.kind === 'chat') {
    if (!isOrcaSessionId(at.session)) {
      return null
    }
    const found = await rpc<OrchestrationPartyLocationResult>('orchestration.partyLocation', {
      address: formatOrcaSessionAddress(at.session)
    }).catch(() => null)
    const location = found?.location
    if (location?.kind === 'chat') {
      return chatStart(location.sessionId)
    }
    return found?.lost ? null : undefined
  }
  if (!at && lead.launch.surface !== 'terminal') {
    return null
  }
  const live = rows.filter((r) => !r.exitCause)
  const mine = live.filter(
    (r) => r.worktreeId === lead.workspaceId && r.agentIdentity === lead.launch.agent
  )
  const row =
    (at && live.find((r) => r.handle === at.handle)) ??
    (at?.pane ? mine.find((r) => paneOf(r) === at.pane) : undefined) ??
    (mine.length === 1 ? mine[0] : undefined)
  if (!row) {
    return null
  }
  return at && row.handle === at.handle && paneOf(row) === at.pane && lead.address
    ? { at, address: lead.address }
    : terminalStart(lead.workspaceId, row)
}

/** Stops the Lead where the host runs it: its own terminal pane, or its chat's tab. */
export async function stopLead(lead: Pick<LeadRecord, 'workspaceId' | 'at'>): Promise<void> {
  const at = lead.at
  if (at?.kind === 'terminal') {
    await rpc('terminal.close', { terminal: at.handle }).catch((error: unknown) =>
      console.warn('[passero] Lead terminal not closed:', error)
    )
    return
  }
  if (at?.kind === 'chat') {
    const store = useAppStore.getState()
    const tab = store.unifiedTabsByWorktree[lead.workspaceId]?.find(
      (t) => t.contentType === 'agent-session' && t.entityId === at.session
    )
    if (tab) {
      store.closeUnifiedTab(tab.id, { preserveWorktreeSelection: true })
    }
  }
}
