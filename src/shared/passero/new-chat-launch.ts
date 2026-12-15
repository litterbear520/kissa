import type { TuiAgent } from '../agent-launch/catalog/tui-agent'
import type { AgentLaunchInputViews } from '../agent-launch/choices/agent-launch-choices'
import type { ExecutionHostId } from '../execution-host/execution-host'

/** What the new chat page starts, in a form one window can hand to the window that owns the workspace. */
export type NewChatStart =
  | {
      readonly kind: 'agent'
      readonly agent: TuiAgent
      readonly surface: 'chat' | 'terminal'
      readonly prompt: string
      readonly executionHostId: ExecutionHostId | undefined
      readonly inputs: AgentLaunchInputViews
    }
  | { readonly kind: 'terminal'; readonly command: string }

export type PasseroNewChatLaunchPayload = {
  readonly kind: 'passero-new-chat'
  readonly repoId: string
  /** Show the workspace in the owner window, or start there without changing what it shows. */
  readonly activate: boolean
  readonly start: NewChatStart
}
