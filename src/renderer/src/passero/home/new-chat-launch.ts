import { useAppStore } from '@/store'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { resumeEphemeralVmWorkspace } from '@/lib/workspace/activation/sidebar-worktree-activation'
import { launchAgentInNewTabWithOutcome } from '@/lib/agent-session/launch/new-tab/launch-agent-in-new-tab'
import { captureNativeChatComposerFocusIntent } from '@/components/native-chat/composer/focus/native-chat-composer-focus-intent'
import { createNewTerminalTab } from '@/components/terminal/tab-lifecycle/terminal-tab-create'
import { runtimeEnvironmentIdOrLocalUnlessTwin } from '@/lib/workspace/ownership/worktree-runtime-owner'
import { isWebRuntimeSessionActive } from '@/runtime/web-session-tabs-sync/identity/web-runtime-session-environment'
import { createWebRuntimeSessionTerminalOnHost } from '@/runtime/hosted-terminals/creation/web-runtime-terminal-creation'
import { agentLaunchPromptOwnership } from '@/lib/agent-session/launch/prompt/new-agent-prompt-outcome'
import { openNewTerminalTabInWorkspace } from '@/store/terminals/tabs/creation/terminal-active-workspace-creation'
import { showClientCreationActionError } from '@/lib/workspace/creation/surface-policy/client-creation-action-error'
import {
  currentWindowKey,
  ownerWindowKeyOfWorkspace
} from '@/lib/workspace/ownership/window-ownership-client'
import { workspaceRefForRenderer } from '@/lib/workspace/ownership/window-ownership-snapshot-queries'
import { dispatchCreatedWorkspaceAgentLaunch } from '@/runtime/window-ownership/window-ownership-created-elsewhere-toast'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import {
  agentPickerFreshLaunchInputs,
  type AgentPickerDraft,
  type AgentPickerEntry
} from '../../../../shared/agent-launch/picker/agent-launch-picker'
import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { workspaceIdentityOf } from '../../../../shared/window-ownership/window-claims'
import type {
  NewChatStart,
  PasseroNewChatLaunchPayload
} from '../../../../shared/passero/new-chat-launch'
import type { WorkspaceRef } from './new-chat-target'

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
  | { kind: 'browser' | 'changes' }

export type NewChatPlusAction = 'terminal' | 'browser' | 'changes'

async function openWorkspace({ worktreeId, hostId }: WorkspaceRef): Promise<boolean> {
  const activated = activateAndRevealWorkspace(worktreeId, {
    executionHostId: hostId,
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

function toStart(launch: NewChatLaunch): NewChatStart {
  return launch.kind !== 'agent'
    ? launch
    : {
        kind: 'agent',
        agent: launch.agent,
        surface: launch.surface,
        prompt: launch.prompt,
        executionHostId: launch.executionHostId,
        inputs: pickLaunchInputs(launch.pick, launch.surface, launch.executionHostId)
      }
}

async function startTerminal(
  worktreeId: string,
  command: string,
  activate: boolean
): Promise<boolean> {
  const environmentId = runtimeEnvironmentIdOrLocalUnlessTwin(useAppStore.getState(), worktreeId)
  if (isWebRuntimeSessionActive(environmentId)) {
    const outcome = await createWebRuntimeSessionTerminalOnHost(
      {
        worktreeId,
        environmentId,
        ...(command ? { command } : {}),
        activate,
        selectWorktree: activate
      },
      { userAct: true }
    ).catch(() => null)
    return outcome?.status === 'created'
  }
  return new Promise((resolve) =>
    createNewTerminalTab(worktreeId, undefined, {
      ...(command ? { command } : {}),
      onSettled: resolve
    })
  )
}

// A paired host answers a terminal or CLI start later; the workspace opens only once the host took it, so a refusal
// leaves the page that sent it, with what was typed.
function waitsForHost(worktreeId: string, start: NewChatStart): boolean {
  return (
    (start.kind === 'terminal' || (start.kind === 'agent' && start.surface === 'terminal')) &&
    isWebRuntimeSessionActive(
      runtimeEnvironmentIdOrLocalUnlessTwin(useAppStore.getState(), worktreeId)
    )
  )
}

function tabIdsOf(worktreeId: string): Set<string> {
  return new Set(
    (useAppStore.getState().unifiedTabsByWorktree[worktreeId] ?? []).map((tab) => tab.id)
  )
}

async function startInWorkspace(
  worktreeId: string,
  start: NewChatStart,
  activate: boolean,
  focusIntent: ReturnType<typeof captureNativeChatComposerFocusIntent>
): Promise<boolean> {
  if (start.kind === 'terminal') {
    return startTerminal(worktreeId, start.command, activate)
  }
  if (start.kind !== 'agent') {
    await runPlusActionInOpenWorkspace(worktreeId, start.kind)
    return true
  }
  const result = launchAgentInNewTabWithOutcome({
    requestId: createNonSecureContextUuid(),
    focusIntent,
    requestedSurface: start.surface,
    selectedExecutionHostId: start.executionHostId,
    agent: start.agent,
    ...start.inputs,
    worktreeId,
    ...(start.prompt ? { prompt: start.prompt } : {}),
    ...(activate ? {} : { activate: false })
  })
  if (!result || 'refused' in result) {
    return false
  }
  return (
    result.surface.kind !== 'host-published' ||
    !start.prompt ||
    agentLaunchPromptOwnership(result.promptDeliveryResult)
  )
}

export async function startNewChatHere(
  workspace: WorkspaceRef,
  start: NewChatStart,
  activate: boolean
): Promise<boolean> {
  const focusIntent = captureNativeChatComposerFocusIntent()
  const { worktreeId } = workspace
  const opensAfterHost = activate && waitsForHost(worktreeId, start)
  if (activate && !opensAfterHost && !(await openWorkspace(workspace))) {
    return false
  }
  const tabsBefore = opensAfterHost ? tabIdsOf(worktreeId) : null
  const launched = await startInWorkspace(
    worktreeId,
    start,
    activate && !opensAfterHost,
    focusIntent
  )
  if (launched && tabsBefore && (await openWorkspace(workspace))) {
    const created = [...tabIdsOf(worktreeId)].find((id) => !tabsBefore.has(id))
    if (created) {
      useAppStore.getState().activateTab(created, { worktreeId })
    }
  }
  return launched
}

async function startInOwnerWindow(
  workspace: WorkspaceRef,
  repoId: string,
  ownerWindowKey: string,
  start: NewChatStart,
  activate: boolean
): Promise<boolean> {
  const ref = workspaceRefForRenderer(workspace.worktreeId, workspace.hostId)
  const payload: PasseroNewChatLaunchPayload = { kind: 'passero-new-chat', repoId, activate, start }
  const result = await dispatchCreatedWorkspaceAgentLaunch({
    requestId: createNonSecureContextUuid(),
    target: { workspace: workspaceIdentityOf(ref.hostId, ref.workspaceKey), ref, ownerWindowKey },
    payload,
    ...(start.kind === 'agent' && start.prompt ? { recoverablePrompt: start.prompt } : {})
  })
  if (result.ok && activate) {
    await window.api?.ownership?.select(ref, { focus: true }).catch((error: unknown) => {
      console.warn('[passero] Failed to show the owner window:', error)
    })
  }
  return result.ok
}

export async function launchInWorkspace(
  workspace: WorkspaceRef,
  repoId: string,
  launch: NewChatLaunch,
  activate = true
): Promise<boolean> {
  const start = toStart(launch)
  const owner = ownerWindowKeyOfWorkspace(workspace.worktreeId, workspace.hostId)
  return owner === currentWindowKey()
    ? startNewChatHere(workspace, start, activate)
    : startInOwnerWindow(workspace, repoId, owner, start, activate)
}

export async function runPlusActionInOpenWorkspace(
  worktreeId: string,
  action: NewChatPlusAction,
  groupId?: string
): Promise<void> {
  const state = useAppStore.getState()
  if (action === 'terminal') {
    await openNewTerminalTabInWorkspace(useAppStore.getState, worktreeId, groupId)
  } else if (action === 'browser') {
    await state
      .openNewBrowserTabInActiveWorkspace(groupId ?? state.ensureWorktreeRootGroup(worktreeId))
      .catch(showClientCreationActionError)
  } else {
    state.setRightSidebarTab('source-control')
    state.setRightSidebarOpen(true)
  }
}
