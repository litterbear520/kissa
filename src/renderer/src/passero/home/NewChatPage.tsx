import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLatestHandler } from '@/lib/use-latest-handler'
import { useAppStore } from '@/store'
import { useShallow } from '@/store/shallow'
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
import { useComposerState } from '@/hooks/useComposerState'
import { getRepoWorkspaceCreationTargetHint } from '@/lib/workspace/creation/project-host-workspace-target'
import { getProjectHostSetupSelectionKey } from '@/lib/workspace/creation/project-host-setup-options'
import { pickGreeting } from './greeting'
import { clearGreetingDraft, useGreetingDraft } from './greeting-draft'
import { launchWhenCreated, submitAndClaimCreation, type CreationClaim } from './created-workspaces'
import {
  findProject,
  projectChatPlace,
  projectChatWorkspace,
  resolveNewChatPlace,
  useNewChatRequest,
  type NewChatLocation,
  type NewChatPlace,
  type NewChatTarget,
  type ProjectRef,
  type WorkspaceRef
} from './new-chat-target'
import { launchInWorkspace, type AgentPick, type NewChatLaunch } from './new-chat-launch'
import { usePlusAvailability } from '@/passero/composer/use-plus-availability'
import { NewChatComposer, type NewChatMode } from './NewChatComposer'
import { LocationChip, NewWorkspaceHostChip, ProjectChip, WorkspaceHostChip } from './NewChatChips'

type DraftChoices = {
  draftKey: string | undefined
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
  workspace,
  repoId,
  choices
}: {
  workspace: WorkspaceRef
  repoId: string
  choices: DraftChoices
}): React.JSX.Element {
  const { worktreeId, hostId } = workspace
  const detectionTarget = useAgentDetectionTargetForWorktree(worktreeId)
  const model = useNewTabAgentMenuRows(worktreeId, true, detectionTarget)
  const plus = usePlusAvailability(worktreeId)
  // A location changed while the host answers swaps this draft out; its late answer then opens nothing.
  const shown = useRef(true)
  useEffect(() => {
    shown.current = true
    return () => {
      shown.current = false
    }
  }, [])
  return (
    <NewChatComposer
      model={model}
      filesWorktreeId={worktreeId}
      executionHostId={hostId}
      draftKey={choices.draftKey}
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
      launch={(launch) => launchInWorkspace(workspace, repoId, launch, true, () => shown.current)}
      plusDisabled={{ browser: plus.browserDisabled, changes: plus.changesDisabled }}
    />
  )
}

const NEVER_CANCELLED = (): boolean => false

// The composer's note never reaches the agent, so the workspace is created empty and the launch runs there afterwards.
function NewWorkspaceDraft({
  project,
  choices
}: {
  project: ProjectRef
  choices: DraftChoices
}): React.JSX.Element {
  const { repoId } = project
  const claim = useRef<CreationClaim | null>(null)
  const [initialWorkspaceTarget] = useState(() => {
    const { repos, projectHostSetups } = useAppStore.getState()
    const repo = findProject({ repos }, project)
    const hint = repo ? getRepoWorkspaceCreationTargetHint(repo, projectHostSetups) : undefined
    return hint && (projectHostSetups.length === 0 || hint.projectHostSetupId) ? hint : undefined
  })
  const { cardProps, submitQuick, createDisabled } = useComposerState({
    initialRepoId: repoId,
    ...(initialWorkspaceTarget ? { initialWorkspaceTarget } : {}),
    persistDraft: false,
    telemetrySource: 'unknown',
    isSubmissionCancelled: NEVER_CANCELLED,
    onCreated: () => claim.current?.onCreated()
  })
  const agentRows = cardProps.agentRows ?? null
  const observation = useAgentMenuObservation(
    agentRows?.target ?? null,
    true,
    agentRows?.detectionTarget
  )
  const sourceWorktreeId = useAppStore(
    (state) => projectChatWorkspace(state, project)?.worktreeId ?? undefined
  )
  const submitLatest = useLatestHandler(submitQuick)

  const launch = async (request: NewChatLaunch): Promise<boolean> => {
    const creationId = await submitAndClaimCreation(claim, () =>
      submitLatest(null, { setupOnly: true, callerProvidesSurface: true })
    )
    if (!creationId) {
      useAppStore.getState().openModal('new-workspace-composer', {
        initialRepoId: repoId,
        telemetrySource: 'unknown'
      })
      return false
    }
    return launchWhenCreated(creationId, (workspace, inView) =>
      launchInWorkspace(workspace, repoId, request, inView)
    )
  }

  const hostOptions = useMemo(
    () =>
      cardProps.projectHostSetupOptions.map((option) => ({
        id: getProjectHostSetupSelectionKey(option),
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
      draftKey={choices.draftKey}
      mode={choices.mode}
      onModeChange={choices.onModeChange}
      pick={choices.pick}
      onPickChange={choices.onPickChange}
      chips={
        <>
          {choices.placeChips}
          <NewWorkspaceHostChip
            options={hostOptions}
            selectedId={
              cardProps.selectedProjectHostSetupId && cardProps.selectedRepoExecutionHostId
                ? getProjectHostSetupSelectionKey({
                    id: cardProps.selectedProjectHostSetupId,
                    hostId: cardProps.selectedRepoExecutionHostId
                  })
                : null
            }
            onChange={cardProps.onProjectHostSetupChange}
          />
        </>
      }
      launch={launch}
      plusDisabled={{ browser: true, changes: true }}
      sendDisabled={createDisabled || cardProps.creating}
    />
  )
}

export function NewChatSurface({
  target,
  draftKey
}: {
  target: NewChatTarget
  draftKey?: string
}): React.JSX.Element {
  const ids = useAppStore(
    useShallow((state) => {
      const { project, location } = resolveNewChatPlace(state, target)
      const workspace = location.kind === 'workspace' ? location.workspace : null
      return {
        repoId: project?.repoId,
        repoHostId: project?.hostId,
        worktreeId: workspace?.worktreeId,
        worktreeHostId: workspace?.hostId
      }
    })
  )
  const resolved = useMemo<NewChatPlace>(() => {
    const { repoId, repoHostId, worktreeId, worktreeHostId } = ids
    return {
      project: repoId && repoHostId ? { repoId, hostId: repoHostId } : null,
      location:
        worktreeId && worktreeHostId
          ? { kind: 'workspace', workspace: { worktreeId, hostId: worktreeHostId } }
          : { kind: 'new-workspace' }
    }
  }, [ids])
  const [chosen, setChosen] = useGreetingDraft(draftKey, 'chosen', null)
  const [mode, setMode] = useGreetingDraft(draftKey, 'mode', { kind: 'chat' })
  const [pick, setPick] = useGreetingDraft(draftKey, 'pick', undefined)

  const { project, location } = chosen ?? resolved
  // A folder workspace's id is not a project: it can neither switch project nor add a workspace.
  const projectKnown = useAppStore((state) => project !== null && !!findProject(state, project))
  const placeChips = (
    <>
      {project === null || projectKnown ? (
        <ProjectChip
          project={project}
          onChange={(next) => setChosen(projectChatPlace(useAppStore.getState(), next))}
        />
      ) : null}
      {project ? (
        <LocationChip
          project={project}
          allowNew={projectKnown}
          location={location}
          onChange={(next: NewChatLocation) => setChosen({ project, location: next })}
        />
      ) : null}
    </>
  )
  const choices: DraftChoices = {
    draftKey,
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
        {project && location.kind === 'workspace' ? (
          <WorkspaceDraft
            key={`${location.workspace.hostId}:${location.workspace.worktreeId}`}
            workspace={location.workspace}
            repoId={project.repoId}
            choices={choices}
          />
        ) : project ? (
          <NewWorkspaceDraft
            key={`${project.hostId}:${project.repoId}`}
            project={project}
            choices={choices}
          />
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

export default function NewChatPage(): React.JSX.Element {
  const { target, seq } = useNewChatRequest()
  // One request keeps its draft while its target changes; leaving it or opening another starts fresh.
  const draftKey = `new-chat:${seq}`
  useEffect(() => () => clearGreetingDraft(draftKey), [draftKey])
  return (
    <div className="absolute inset-0 flex flex-col bg-background">
      <NewChatSurface key={seq} target={target} draftKey={draftKey} />
      <GitHubFooter />
    </div>
  )
}
