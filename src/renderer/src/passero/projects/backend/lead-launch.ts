// Starting the Router or a Lead: a folder workspace rooted at its folder in the Home repo, and an agent of the
// user's choice in it (chat or terminal, picked once). Orca's own launch path runs it, so every vendor works.
import { useAppStore } from '@/store'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { editAgentPickerDraft } from '../../../../../shared/agent-launch/picker/agent-launch-picker'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import { makePaneKey } from '../../../../../shared/workspace-layout/stable-pane-id'
import type { Tab } from '../../../../../shared/workspace-layout/tab-groups/tab-types'
import { launchInWorkspace, type AgentPick } from '../../home/new-chat-launch'
import type { LaunchConfig } from '../model'
import type { LeadRecord } from './home-record'

const LOCAL = { kind: 'local' } as const
const HOST = LOCAL_EXECUTION_HOST_ID as ExecutionHostId

export const rpc = <T>(method: string, params?: unknown): Promise<T> =>
  callRuntimeRpc<T>(LOCAL, method, params)

/** The project group every Home folder workspace sits in: rooted at the Home repo, made the first time. */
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

/** Reuses the folder workspace already rooted at this folder, so running setup twice makes one. */
export async function folderWorkspace(
  groupId: string,
  folderPath: string,
  name: string
): Promise<string> {
  const store = useAppStore.getState()
  const existing = store.folderWorkspaces.find(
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

function pickOf(launch: LaunchConfig): AgentPick {
  const agent = launch.agent as TuiAgent
  const draft = editAgentPickerDraft(
    { agent, surface: launch.surface, choices: {}, arguments: undefined },
    {
      ...(launch.model ? { model: launch.model } : {}),
      ...(launch.effort ? { options: { effort: launch.effort } } : {})
    }
  )
  return { agent, draft }
}

const agentTabs = (worktreeId: string): Tab[] =>
  (useAppStore.getState().unifiedTabsByWorktree[worktreeId] ?? []).filter(
    (t) => t.contentType === 'terminal' || t.contentType === 'agent-session'
  )

async function until<T>(read: () => Promise<T | null> | T | null, ms = 20_000): Promise<T | null> {
  const end = Date.now() + ms
  for (;;) {
    const value = await read()
    if (value !== null || Date.now() > end) {
      return value
    }
    await new Promise((r) => setTimeout(r, 300))
  }
}

export const hasAgentTab = (worktreeId: string): boolean => agentTabs(worktreeId).length > 0

type TerminalRow = { handle: string; worktreeId: string; tabId: string; leafId: string }

async function terminalOf(worktreeId: string, tabId: string): Promise<TerminalRow | null> {
  const listed = await rpc<{ terminals: TerminalRow[] }>('terminal.list', {
    includePreview: false
  }).catch(() => null)
  return (
    listed?.terminals.find(
      (t) => t.worktreeId === worktreeId && (t.tabId === tabId || t.tabId.endsWith(tabId))
    ) ?? null
  )
}

/** How orchestration reaches the agent in this tab: its chat session's address, or its terminal handle. */
export async function addressOf(
  worktreeId: string,
  tab: Tab
): Promise<Pick<LeadRecord, 'address' | 'terminal'>> {
  if (tab.contentType === 'agent-session') {
    const result = await rpc<{ orcaSessionId: string | null }>('orchestration.sessionAddress', {
      sessionId: tab.entityId
    }).catch(() => null)
    return { address: result?.orcaSessionId ?? null, terminal: null }
  }
  const row = await until(() => terminalOf(worktreeId, tab.entityId))
  if (!row) {
    return { address: null, terminal: null }
  }
  const agentId = await rpc<{ orcaSessionId: string | null }>('terminal.agentId', {
    paneKey: makePaneKey(row.tabId, row.leafId),
    worktreeId
  }).catch(() => null)
  return { address: agentId?.orcaSessionId ?? row.handle, terminal: row.handle }
}

/** Starts the agent with its first prompt and reports where it runs; the newest agent tab in the workspace is it. */
export async function launchLead(
  worktreeId: string,
  launch: LaunchConfig,
  prompt: string
): Promise<Omit<LeadRecord, 'workspaceId' | 'launch'>> {
  const before = new Set(agentTabs(worktreeId).map((t) => t.id))
  const launched = await launchInWorkspace({ worktreeId, hostId: HOST }, '', {
    kind: 'agent',
    agent: launch.agent as TuiAgent,
    surface: launch.surface,
    prompt,
    executionHostId: undefined,
    pick: pickOf(launch)
  })
  if (!launched) {
    throw new Error(`${launch.agent} did not start`)
  }
  const tab = await until(() => agentTabs(worktreeId).find((t) => !before.has(t.id)) ?? null)
  if (!tab) {
    return { tabId: null, address: null, terminal: null }
  }
  return { tabId: tab.id, ...(await addressOf(worktreeId, tab)) }
}

/** Re-reads where a running Router or Lead is reachable, after a restart or /clear moved it. A workspace whose
 *  tabs are not restored yet keeps what was recorded. */
export async function refreshAddress<T extends LeadRecord>(record: T): Promise<T> {
  const tabs = agentTabs(record.workspaceId)
  const tab = tabs.find((t) => t.id === record.tabId) ?? tabs.at(-1)
  if (!tab) {
    return record
  }
  const found = await addressOf(record.workspaceId, tab)
  return found.address ? { ...record, tabId: tab.id, ...found } : record
}

/** Stops the agent by closing its tabs; the folder and its files stay. */
export function stopLead(record: LeadRecord): void {
  const store = useAppStore.getState()
  for (const tab of agentTabs(record.workspaceId)) {
    store.closeUnifiedTab(tab.id, { preserveWorktreeSelection: true })
  }
}
