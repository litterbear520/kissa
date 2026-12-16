import { useAppStore } from '@/store'
import { waitForWorkspaceSessionReady } from '@/lib/workspace/activation/worktree-agent-activation-gate'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { editAgentPickerDraft } from '../../../../../shared/agent-launch/picker/agent-launch-picker'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'
import { isTuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent-config'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import { makePaneKey } from '../../../../../shared/workspace-layout/stable-pane-id'
import type { Tab } from '../../../../../shared/workspace-layout/tab-groups/tab-types'
import { startAgentTab, type AgentPick } from '../../home/new-chat-launch'
import type { LaunchConfig } from '../model'
import { withLeadAt, type LeadRecord } from './home-record'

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

const tabOf = (worktreeId: string, tabId: string | null): Tab | null =>
  (tabId &&
    useAppStore
      .getState()
      .unifiedTabsByWorktree[worktreeId]?.find(
        (t) =>
          (t.id === tabId || t.entityId === tabId) &&
          (t.contentType === 'terminal' || t.contentType === 'agent-session')
      )) ||
  null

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

type TerminalRow = { handle: string; worktreeId: string; tabId: string; leafId: string }

async function terminalOf(worktreeId: string, tab: Tab): Promise<TerminalRow | null> {
  const listed = await rpc<{ terminals: TerminalRow[] }>('terminal.list', {
    includePreview: false
  }).catch(() => null)
  return (
    listed?.terminals.find(
      (t) => t.worktreeId === worktreeId && (t.tabId === tab.id || t.tabId === tab.entityId)
    ) ?? null
  )
}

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
  const row = await until(() => terminalOf(worktreeId, tab))
  if (!row) {
    return { address: null, terminal: null }
  }
  const agentId = await rpc<{ orcaSessionId: string | null }>('terminal.agentId', {
    paneKey: makePaneKey(row.tabId, row.leafId),
    worktreeId
  }).catch(() => null)
  return { address: agentId?.orcaSessionId ?? row.handle, terminal: row.handle }
}

/** Starts the Lead and returns the tab that launch opened: the Lead is that tab, never one the user opens beside it. */
export async function launchLead(
  worktreeId: string,
  launch: LaunchConfig,
  prompt: string
): Promise<Pick<LeadRecord, 'address' | 'terminal' | 'tabId'>> {
  const agent = launch.agent
  if (!isTuiAgent(agent)) {
    throw new Error(`${agent} is not an agent Orca can start`)
  }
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
  const tab = started.tabId ? await until(() => tabOf(worktreeId, started.tabId ?? null)) : null
  if (!started.launched || !tab) {
    throw new Error(`${launch.agent} did not start`)
  }
  return { tabId: tab.id, ...(await addressOf(worktreeId, tab)) }
}

/** Re-reads the address of the Lead's own tab; with that tab gone the Lead is not running. */
export async function refreshAddress<T extends LeadRecord>(record: T): Promise<T> {
  // Before the saved tabs are restored, a missing tab says nothing.
  if (!(await waitForWorkspaceSessionReady())) {
    return record
  }
  const tab = tabOf(record.workspaceId, record.tabId)
  if (!tab) {
    return record.tabId || record.address || record.terminal
      ? withLeadAt(record, { address: null, terminal: null, tabId: null })
      : record
  }
  const found = await addressOf(record.workspaceId, tab)
  return found.address ? withLeadAt(record, { tabId: tab.id, ...found }) : record
}

export const leadRunning = (record: LeadRecord): boolean =>
  tabOf(record.workspaceId, record.tabId) !== null

export function stopLead(record: LeadRecord): void {
  const tab = tabOf(record.workspaceId, record.tabId)
  if (tab) {
    useAppStore.getState().closeUnifiedTab(tab.id, { preserveWorktreeSelection: true })
  }
}
