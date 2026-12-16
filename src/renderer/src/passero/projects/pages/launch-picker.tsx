import { useAgentMenuObservation } from '@/components/agent/launch-menu/use-new-tab-agent-menu-rows'
import { useAgentDetectionTargetForWorktree } from '@/lib/agent-session/launch/inventory/useAgentDetectionTarget'
import { PasseroLaunchModelPicker } from '@/passero/model-picker/PasseroLaunchModelPicker'
import { isTuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent-config'
import type { AgentPickerDraft } from '../../../../../shared/agent-launch/picker/agent-launch-picker'
import type { LaunchConfig } from '../model'

function draftOf(launch: LaunchConfig): AgentPickerDraft | undefined {
  if (!isTuiAgent(launch.agent)) {
    return undefined
  }
  return {
    agent: launch.agent,
    surface: launch.surface,
    choices: {
      ...(launch.model ? { model: launch.model } : {}),
      ...(launch.effort ? { options: { effort: launch.effort } } : {})
    },
    arguments: undefined
  }
}

/** The app's own agent, model and level picker, for a Lead or Worker launch setting. */
export function LaunchPicker({
  launch,
  worktreeId,
  onChange
}: {
  launch: LaunchConfig
  worktreeId: string | null
  onChange: (launch: LaunchConfig) => void
}): React.JSX.Element {
  const detection = useAgentDetectionTargetForWorktree(worktreeId)
  const { model } = useAgentMenuObservation(worktreeId, true, detection, { terminalOffered: true })
  return (
    <span data-hp="mpick-host">
      <PasseroLaunchModelPicker
        model={model}
        agent={isTuiAgent(launch.agent) ? launch.agent : null}
        value={draftOf(launch)}
        cli={launch.surface === 'terminal'}
        worktreeId={worktreeId ?? undefined}
        onPick={(agent, draft) =>
          onChange({
            agent,
            model: draft?.choices.model ?? null,
            effort: draft?.choices.options?.effort ?? null,
            surface: launch.surface
          })
        }
      />
    </span>
  )
}
