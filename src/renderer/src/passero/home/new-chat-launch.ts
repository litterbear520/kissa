import { useAppStore } from '@/store'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { resumeEphemeralVmWorkspace } from '@/lib/workspace/activation/sidebar-worktree-activation'
import { launchAgentInNewTabWithOutcome } from '@/lib/agent-session/launch/new-tab/launch-agent-in-new-tab'
import { captureNativeChatComposerFocusIntent } from '@/components/native-chat/composer/focus/native-chat-composer-focus-intent'
import { createNewTerminalTab } from '@/components/terminal/tab-lifecycle/terminal-tab-create'
import { showClientCreationActionError } from '@/lib/workspace/creation/surface-policy/client-creation-action-error'
import { findPendingWorktreeCreationId } from '@/lib/workspace/creation/pending-worktree-creation'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import {
  agentPickerFreshLaunchInputs,
  type AgentPickerDraft,
  type AgentPickerEntry
} from '../../../../shared/agent-launch/picker/agent-launch-picker'
import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'

export type AgentPick = { agent: TuiAgent; draft?: AgentPickerDraft; entry?: AgentPickerEntry }

/** What the page's send starts. */
export type NewChatLaunch =
  | {
      kind: 'agent'
      agent: TuiAgent
      surface: 'chat' | 'terminal'
      prompt: string
      executionHostId: ExecutionHostId | undefined
      pick: AgentPick | undefined
    }
  | { kind: 'terminal'; command: string }

/** The + menu's actions besides attaching a file. */
export type NewChatPlusAction = 'terminal' | 'browser' | 'changes'

async function openWorkspace(worktreeId: string): Promise<boolean> {
  const activated = activateAndRevealWorkspace(worktreeId, {
    navigationIntent: 'user-open',
    showWorkspaceList: true,
    revealInSidebar: false,
    // What the page starts is this workspace's first surface: nothing is seeded before it.
    providesInitialSurface: true
  })
  if (activated === false) {
    return false
  }
  await resumeEphemeralVmWorkspace(worktreeId)
  return useAppStore.getState().activeWorktreeId === worktreeId
}

export function pickLaunchInputs(
  pick: AgentPick | undefined,
  surface: 'chat' | 'terminal',
  executionHostId: ExecutionHostId | undefined
) {
  return pick?.draft && pick.draft.agent === pick.agent
    ? agentPickerFreshLaunchInputs(
        { ...pick.draft, surface },
        { surface, executionHostId },
        pick.entry
      )
    : {}
}

export async function launchInWorkspace(
  worktreeId: string,
  launch: NewChatLaunch
): Promise<boolean> {
  const focusIntent = captureNativeChatComposerFocusIntent()
  if (!(await openWorkspace(worktreeId))) {
    return false
  }
  if (launch.kind === 'terminal') {
    createNewTerminalTab(worktreeId, undefined, launch.command ? { command: launch.command } : {})
    return true
  }
  const result = launchAgentInNewTabWithOutcome({
    requestId: createNonSecureContextUuid(),
    focusIntent,
    requestedSurface: launch.surface,
    selectedExecutionHostId: launch.executionHostId,
    agent: launch.agent,
    ...pickLaunchInputs(launch.pick, launch.surface, launch.executionHostId),
    worktreeId,
    ...(launch.prompt ? { prompt: launch.prompt } : {})
  })
  return Boolean(result && !('refused' in result))
}

export async function runPlusAction(worktreeId: string, action: NewChatPlusAction): Promise<void> {
  if (!(await openWorkspace(worktreeId))) {
    return
  }
  const state = useAppStore.getState()
  if (action === 'terminal') {
    createNewTerminalTab(worktreeId)
  } else if (action === 'browser') {
    await state
      .openNewBrowserTabInActiveWorkspace(state.ensureWorktreeRootGroup(worktreeId))
      .catch(showClientCreationActionError)
  } else {
    state.setRightSidebarTab('source-control')
    state.setRightSidebarOpen(true)
  }
}

const CREATED_WORKSPACE_WAIT_MS = 10 * 60_000

/** Runs the command in a new terminal of the project's next new workspace once its creation ends. */
export function runCommandInNextWorkspace(repoId: string, command: string): void {
  const before = new Set(
    (selectWorktreesByRepo(useAppStore.getState())[repoId] ?? []).map((worktree) => worktree.id)
  )
  const stop = (): void => {
    unsubscribe()
    window.clearTimeout(timer)
  }
  const unsubscribe = useAppStore.subscribe((state) => {
    const created = (selectWorktreesByRepo(state)[repoId] ?? []).find(
      (worktree) => !before.has(worktree.id)
    )
    if (!created || findPendingWorktreeCreationId(state.pendingWorktreeCreations, created.id)) {
      return
    }
    stop()
    createNewTerminalTab(created.id, undefined, { command })
  })
  const timer = window.setTimeout(stop, CREATED_WORKSPACE_WAIT_MS)
}
