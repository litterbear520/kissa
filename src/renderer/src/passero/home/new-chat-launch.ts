import { useAppStore } from '@/store'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { resumeEphemeralVmWorkspace } from '@/lib/workspace/activation/sidebar-worktree-activation'
import { launchAgentInNewTabWithOutcome } from '@/lib/agent-session/launch/new-tab/launch-agent-in-new-tab'
import { captureNativeChatComposerFocusIntent } from '@/components/native-chat/composer/focus/native-chat-composer-focus-intent'
import { createNewTerminalTab } from '@/components/terminal/tab-lifecycle/terminal-tab-create'
import { runtimeEnvironmentIdOrLocalUnlessTwin } from '@/lib/workspace/ownership/worktree-runtime-owner'
import { isWebRuntimeSessionActive } from '@/runtime/web-session-tabs-sync/identity/web-runtime-session-environment'
import { createWebRuntimeSessionTerminalOnHost } from '@/runtime/hosted-terminals/creation/web-runtime-terminal-creation'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { getAgentLabel } from '@/lib/agent-catalog/agent-catalog'
import { newAgentPromptOutcome } from '@/lib/agent-session/launch/prompt/new-agent-prompt-outcome'
import { activeAgentNotesSendFailureMessage } from '@/lib/agent-session/messaging/terminal/active-agent-note-send-result'
import type { StructuredPromptDeliveryResult } from '@/lib/agent-session/launch/structured-agent-session-launch-callers'
import type { StructuredAgentLaunchSettlement } from '@/lib/agent-session/launch/continuation/structured-agent-launch-settlement'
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
import { useNewChatRequest, type WorkspaceRef } from './new-chat-target'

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

/** `settlement`: a chat launch's outcome once its host admits, declines or drops the chat. */
export type Started = {
  launched: boolean
  tabId?: string
  settlement?: Promise<StructuredAgentLaunchSettlement>
}

async function startTerminal(
  worktreeId: string,
  command: string,
  activate: boolean,
  selectWorktree: boolean
): Promise<Started> {
  const environmentId = runtimeEnvironmentIdOrLocalUnlessTwin(useAppStore.getState(), worktreeId)
  if (isWebRuntimeSessionActive(environmentId)) {
    const outcome = await createWebRuntimeSessionTerminalOnHost(
      {
        worktreeId,
        environmentId,
        ...(command ? { command } : {}),
        activate,
        selectWorktree: activate && selectWorktree
      },
      { userAct: true }
    ).catch(() => null)
    return outcome?.status === 'created'
      ? { launched: true, ...(outcome.mirroredTabId ? { tabId: outcome.mirroredTabId } : {}) }
      : { launched: false }
  }
  return new Promise((resolve) =>
    createNewTerminalTab(worktreeId, undefined, {
      ...(command ? { command } : {}),
      onSettled: (launched) => resolve({ launched })
    })
  )
}

function isPairedHostTerminalStart(worktreeId: string, start: NewChatStart): boolean {
  return (
    (start.kind === 'terminal' || (start.kind === 'agent' && start.surface === 'terminal')) &&
    isWebRuntimeSessionActive(
      runtimeEnvironmentIdOrLocalUnlessTwin(useAppStore.getState(), worktreeId)
    )
  )
}

// The host took the first message; a refusal nothing has told yet says why once, as the tab bar's launch menu does.
async function tookPrompt(
  agent: TuiAgent,
  delivery: Promise<StructuredPromptDeliveryResult>
): Promise<boolean> {
  const { delivered, failure } = await newAgentPromptOutcome({ delivery })
  if (failure) {
    toast.error(
      translate('auto.store.slices.ui.53883b7bc3', "Couldn't send to {{value0}}", {
        value0: getAgentLabel(agent)
      }),
      {
        description: activeAgentNotesSendFailureMessage(failure.status, {
          explicitTarget: true,
          code: failure.code
        })
      }
    )
  }
  return delivered
}

async function startInWorkspace(
  worktreeId: string,
  start: NewChatStart,
  activate: boolean,
  selectWorktree: boolean,
  focusIntent: ReturnType<typeof captureNativeChatComposerFocusIntent>
): Promise<Started> {
  if (start.kind === 'terminal') {
    return startTerminal(worktreeId, start.command, activate, selectWorktree)
  }
  if (start.kind !== 'agent') {
    await runPlusActionInOpenWorkspace(worktreeId, start.kind)
    return { launched: true }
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
    ...(activate ? {} : { activate: false }),
    ...(selectWorktree ? {} : { selectWorktree: false as const })
  })
  if (!result || 'refused' in result) {
    return { launched: false }
  }
  const settlement = result.structuredSettlement ? { settlement: result.structuredSettlement } : {}
  if (result.surface.kind !== 'host-published') {
    return { launched: true, tabId: result.surface.tabId, ...settlement }
  }
  const completion = 'terminalCompletion' in result ? await result.terminalCompletion : undefined
  const launched =
    start.prompt && result.promptDeliveryResult
      ? await tookPrompt(start.agent, result.promptDeliveryResult)
      : !completion || completion.outcome.status === 'created'
  return { launched, ...(completion?.tabId ? { tabId: completion.tabId } : {}), ...settlement }
}

function pageShown(): string {
  const { activeView, activeWorktreeId, activePendingCreationId } = useAppStore.getState()
  return `${useNewChatRequest.getState().seq} ${activeView} ${activeWorktreeId ?? ''} ${activePendingCreationId ?? ''}`
}

export async function startNewChatHere(
  workspace: WorkspaceRef,
  start: NewChatStart,
  activate: boolean,
  senderShown: () => boolean = () => true
): Promise<boolean> {
  return (await startHere(workspace, start, activate, senderShown)).launched
}

/** Starts an agent in this window and names the tab it opened, so the caller can tell it apart from tabs the user opens. */
export function startAgentTab(
  workspace: WorkspaceRef,
  launch: Extract<NewChatLaunch, { kind: 'agent' }>,
  activate = true
): Promise<Started> {
  return startHere(workspace, toStart(launch), activate, () => true)
}

async function startHere(
  workspace: WorkspaceRef,
  start: NewChatStart,
  activate: boolean,
  senderShown: () => boolean
): Promise<Started> {
  const focusIntent = captureNativeChatComposerFocusIntent()
  const { worktreeId } = workspace
  const opensWorkspaceOnlyIfHostAccepts = activate && isPairedHostTerminalStart(worktreeId, start)
  if (activate && !opensWorkspaceOnlyIfHostAccepts && !(await openWorkspace(workspace))) {
    return { launched: false }
  }
  const pageAtSend = pageShown()
  const { launched, tabId, settlement } = await startInWorkspace(
    worktreeId,
    start,
    activate,
    !opensWorkspaceOnlyIfHostAccepts,
    focusIntent
  )
  const userStayed = pageShown() === pageAtSend && senderShown()
  if (
    launched &&
    opensWorkspaceOnlyIfHostAccepts &&
    userStayed &&
    (await openWorkspace(workspace))
  ) {
    const state = useAppStore.getState()
    if (tabId && state.unifiedTabsByWorktree[worktreeId]?.some((tab) => tab.id === tabId)) {
      state.activateTab(tabId, { worktreeId })
    }
  }
  return { launched, ...(tabId ? { tabId } : {}), ...(settlement ? { settlement } : {}) }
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
  activate = true,
  senderShown?: () => boolean
): Promise<boolean> {
  const start = toStart(launch)
  const owner = ownerWindowKeyOfWorkspace(workspace.worktreeId, workspace.hostId)
  return owner === currentWindowKey()
    ? startNewChatHere(workspace, start, activate, senderShown)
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
