import { useMemo, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useLatestHandler } from '@/lib/use-latest-handler'
import { useAppStore } from '@/store'
import { useTranslate } from '@/i18n/use-translate'
import { PasseroMark } from '@/passero/brand/PasseroMark'
import { GitHubStarButton, LandingPreflight } from '@/components/onboarding/landing/Landing'
import { useLandingOrcaStarState } from '@/components/onboarding/landing/landing-github-star-state'
import { hasGitHubBackedProject } from '@/components/onboarding/landing/landing-preflight-issues'
import {
  useNewTabAgentMenuRows,
  useAgentMenuObservation
} from '@/components/agent/launch-menu/use-new-tab-agent-menu-rows'
import { useAgentDetectionTargetForWorktree } from '@/lib/agent-session/launch/inventory/useAgentDetectionTarget'
import { quickWorkspacePickerInputs } from '@/lib/workspace/creation/quick-workspace-agent-selection'
import { useComposerState } from '@/hooks/useComposerState'
import type { QuickSubmitOptions } from '@/hooks/composer-state/submission/quick-creation-request'
import { getRepoExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import { pickGreeting } from './greeting'
import {
  projectChatPlace,
  projectChatWorkspaceId,
  resolveNewChatPlace,
  useNewChatRequest,
  type NewChatLocation,
  type NewChatPlace,
  type NewChatTarget
} from './new-chat-target'
import {
  launchInWorkspace,
  runCommandWhenCreated,
  runPlusAction,
  type AgentPick,
  type NewChatLaunch,
  type NewChatPlusAction
} from './new-chat-launch'
import { NewChatComposer, type NewChatMode } from './NewChatComposer'
import { LocationChip, NewWorkspaceHostChip, ProjectChip, WorkspaceHostChip } from './NewChatChips'

type DraftChoices = {
  mode: NewChatMode
  onModeChange: (mode: NewChatMode) => void
  pick: AgentPick | undefined
  onPickChange: (pick: AgentPick) => void
  placeChips: ReactNode
}

function Greeting(): React.JSX.Element {
  const t = useTranslate()
  const [greeting] = useState(() => pickGreeting(new Date()))
  return (
    <div className="mb-8 flex items-center justify-center gap-4 text-foreground">
      <PasseroMark className="size-10" />
      <h1 className="font-serif text-4xl font-normal tracking-wide whitespace-nowrap">
        {greeting(t)}
      </h1>
    </div>
  )
}

function WorkspaceDraft({
  worktreeId,
  choices
}: {
  worktreeId: string
  choices: DraftChoices
}): React.JSX.Element {
  const detectionTarget = useAgentDetectionTargetForWorktree(worktreeId)
  const model = useNewTabAgentMenuRows(worktreeId, true, detectionTarget)
  const hostId = useAppStore((state) => {
    const worktree = state.getKnownWorktreeById(worktreeId)
    const repo = state.repos.find((candidate) => candidate.id === worktree?.repoId)
    return worktree?.hostId ?? (repo ? getRepoExecutionHostId(repo) : undefined)
  })
  return (
    <NewChatComposer
      model={model}
      filesWorktreeId={worktreeId}
      executionHostId={hostId}
      mode={choices.mode}
      onModeChange={choices.onModeChange}
      pick={choices.pick}
      onPickChange={choices.onPickChange}
      chips={
        <>
          {choices.placeChips}
          <WorkspaceHostChip hostId={hostId} />
        </>
      }
      launch={(launch) => launchInWorkspace(worktreeId, launch)}
      onPlusAction={(action) => void runPlusAction(worktreeId, action)}
      plusDisabled={{ browser: false, changes: false }}
    />
  )
}

type QueuedCreate = { note: string; agent: TuiAgent | null; options: QuickSubmitOptions }

const NEVER_CANCELLED = (): boolean => false

/** A new workspace goes through the new-workspace composer's own quick create, which shows the
 *  chat before the worktree exists; the prompt is that composer's note, as there. */
function NewWorkspaceDraft({
  repoId,
  choices
}: {
  repoId: string
  choices: DraftChoices
}): React.JSX.Element {
  const { cardProps, submitQuick, createDisabled } = useComposerState({
    initialRepoId: repoId,
    persistDraft: false,
    telemetrySource: 'unknown',
    isSubmissionCancelled: NEVER_CANCELLED
  })
  const agentRows = cardProps.agentRows ?? null
  const observation = useAgentMenuObservation(
    agentRows?.target ?? null,
    true,
    agentRows?.detectionTarget
  )
  const sourceWorktreeId = useAppStore(
    (state) => projectChatWorkspaceId(state, repoId) ?? undefined
  )
  const submitLatest = useLatestHandler(submitQuick)
  const { onNoteChange } = cardProps

  // The note is composer state: commit it first so the submit reads the prompt.
  const create = (next: QueuedCreate, command?: string): boolean => {
    flushSync(() => onNoteChange(next.note))
    const before = new Set(Object.keys(useAppStore.getState().pendingWorktreeCreations))
    void submitLatest(next.agent, next.options).then(() => {
      const creationId = Object.keys(useAppStore.getState().pendingWorktreeCreations).find(
        (id) => !before.has(id)
      )
      if (command && creationId) {
        runCommandWhenCreated(creationId, command)
      }
    })
    return true
  }

  const launch = (request: NewChatLaunch): boolean => {
    if (request.kind === 'terminal') {
      return create(
        { note: '', agent: null, options: { setupOnly: Boolean(request.command) } },
        request.command || undefined
      )
    }
    const { choice } = observation.selectionFor(request.agent, request.surface)
    const draft =
      request.pick?.draft && request.pick.draft.agent === request.agent
        ? { ...request.pick.draft, surface: request.surface }
        : undefined
    return create({
      note: request.prompt,
      agent: request.agent,
      options: {
        launchChoice: choice,
        ...quickWorkspacePickerInputs(draft, request.pick?.entry, choice?.executionHostId)
      }
    })
  }

  const hostOptions = useMemo(
    () =>
      cardProps.projectHostSetupOptions.map((option) => ({
        id: option.id,
        hostId: option.hostId,
        label: option.label
      })),
    [cardProps.projectHostSetupOptions]
  )

  return (
    <NewChatComposer
      model={observation.model}
      filesWorktreeId={sourceWorktreeId}
      executionHostId={cardProps.selectedRepoExecutionHostId ?? undefined}
      mode={choices.mode}
      onModeChange={choices.onModeChange}
      pick={choices.pick}
      onPickChange={choices.onPickChange}
      chips={
        <>
          {choices.placeChips}
          <NewWorkspaceHostChip
            options={hostOptions}
            selectedId={cardProps.selectedProjectHostSetupId ?? null}
            onChange={cardProps.onProjectHostSetupChange}
          />
        </>
      }
      launch={launch}
      onPlusAction={(action: NewChatPlusAction) => {
        if (action === 'terminal') {
          create({ note: '', agent: null, options: {} })
        }
      }}
      plusDisabled={{ browser: true, changes: true }}
      sendDisabled={createDisabled || cardProps.creating}
    />
  )
}

export function NewChatSurface({ target }: { target: NewChatTarget }): React.JSX.Element {
  // Until the user picks, follow the target as projects and workspaces load.
  const targetRepoId = useAppStore((state) => resolveNewChatPlace(state, target).repoId)
  const targetWorktreeId = useAppStore((state) => {
    const { location } = resolveNewChatPlace(state, target)
    return location.kind === 'workspace' ? location.worktreeId : null
  })
  const [chosen, setChosen] = useState<NewChatPlace | null>(null)
  const [mode, setMode] = useState<NewChatMode>({ kind: 'chat' })
  const [pick, setPick] = useState<AgentPick>()

  const { repoId, location } = chosen ?? {
    repoId: targetRepoId,
    location: targetWorktreeId
      ? { kind: 'workspace' as const, worktreeId: targetWorktreeId }
      : { kind: 'new-workspace' as const }
  }
  const placeChips = (
    <>
      <ProjectChip
        repoId={repoId}
        onChange={(next) => setChosen(projectChatPlace(useAppStore.getState(), next))}
      />
      {repoId ? (
        <LocationChip
          repoId={repoId}
          location={location}
          onChange={(next: NewChatLocation) => setChosen({ repoId, location: next })}
        />
      ) : null}
    </>
  )
  const choices: DraftChoices = {
    mode,
    onModeChange: setMode,
    pick,
    onPickChange: setPick,
    placeChips
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-8 pt-6 pb-36 scrollbar-sleek">
      <div className="flex w-full max-w-[720px] flex-col">
        <Greeting />
        {repoId && location.kind === 'workspace' ? (
          <WorkspaceDraft
            key={location.worktreeId}
            worktreeId={location.worktreeId}
            choices={choices}
          />
        ) : repoId ? (
          <NewWorkspaceDraft key={repoId} repoId={repoId} choices={choices} />
        ) : (
          <div className="flex items-center gap-1 px-1">{placeChips}</div>
        )}
        <div className="mt-6 flex justify-center empty:hidden">
          <LandingPreflight />
        </div>
      </div>
    </div>
  )
}

function GitHubFooter(): React.JSX.Element | null {
  const repos = useAppStore((state) => state.repos)
  const [starState, setStarState] = useLandingOrcaStarState()
  const shows = repos.length === 0 || hasGitHubBackedProject(repos)
  return shows ? (
    <div className="absolute right-0 bottom-6 left-0 flex justify-center">
      <GitHubStarButton hasRepos={repos.length > 0} state={starState} setState={setStarState} />
    </div>
  ) : null
}

/** The main area with no workspace selected: a fresh draft for each New chat. */
export default function NewChatPage(): React.JSX.Element {
  const { target, seq } = useNewChatRequest()
  return (
    <div className="absolute inset-0 flex flex-col bg-background">
      <NewChatSurface key={seq} target={target} />
      <GitHubFooter />
    </div>
  )
}
