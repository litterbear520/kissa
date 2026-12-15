import { useAppStore } from '@/store'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { resumeEphemeralVmWorkspace } from '@/lib/workspace/activation/sidebar-worktree-activation'
import { launchAgentInNewTabWithOutcome } from '@/lib/agent-session/launch/new-tab/launch-agent-in-new-tab'
import { captureNativeChatComposerFocusIntent } from '@/components/native-chat/composer/focus/native-chat-composer-focus-intent'
import { createNewTerminalTab } from '@/components/terminal/tab-lifecycle/terminal-tab-create'
import { showClientCreationActionError } from '@/lib/workspace/creation/surface-policy/client-creation-action-error'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import {
  agentPickerFreshLaunchInputs,
  type AgentPickerDraft,
  type AgentPickerEntry
} from '../../../../shared/agent-launch/picker/agent-launch-picker'
import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'

export type AgentPick = { agent: TuiAgent; draft?: AgentPickerDraft; entry?: AgentPickerEntry }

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

export type NewChatPlusAction = 'terminal' | 'browser' | 'changes'

async function openWorkspace(worktreeId: string): Promise<boolean> {
  const activated = activateAndRevealWorkspace(worktreeId, {
    navigationIntent: 'user-open',
    showWorkspaceList: true,
    revealInSidebar: false,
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

// `activate: false` starts it in a workspace the user has since left, without taking them back there.
export async function launchInWorkspace(
  worktreeId: string,
  launch: NewChatLaunch,
  activate = true
): Promise<boolean> {
  const focusIntent = captureNativeChatComposerFocusIntent()
  if (activate && !(await openWorkspace(worktreeId))) {
    return false
  }
  if (launch.kind === 'terminal') {
    return new Promise((resolve) =>
      createNewTerminalTab(worktreeId, undefined, {
        ...(launch.command ? { command: launch.command } : {}),
        onSettled: resolve
      })
    )
  }
  const result = launchAgentInNewTabWithOutcome({
    requestId: createNonSecureContextUuid(),
    focusIntent,
    requestedSurface: launch.surface,
    selectedExecutionHostId: launch.executionHostId,
    agent: launch.agent,
    ...pickLaunchInputs(launch.pick, launch.surface, launch.executionHostId),
    worktreeId,
    ...(launch.prompt ? { prompt: launch.prompt } : {}),
    ...(activate ? {} : { activate: false })
  })
  return Boolean(result && !('refused' in result))
}

export async function runPlusAction(worktreeId: string, action: NewChatPlusAction): Promise<void> {
  if (await openWorkspace(worktreeId)) {
    await runPlusActionInOpenWorkspace(worktreeId, action)
  }
}

/** For a chat already on screen in its workspace: no activation, which would also reveal the workspace list. */
export async function runPlusActionInOpenWorkspace(
  worktreeId: string,
  action: NewChatPlusAction
): Promise<void> {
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
