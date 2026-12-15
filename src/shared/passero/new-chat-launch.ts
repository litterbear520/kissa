import type { TuiAgent } from '../agent-launch/catalog/tui-agent'
import type { AgentLaunchInputViews } from '../agent-launch/choices/agent-launch-choices'
import type { ExecutionHostId } from '../execution-host/execution-host'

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
  /** The + menu's browser and changes, run in the window that owns the workspace. */
  | { readonly kind: 'browser' | 'changes' }

export type PasseroNewChatLaunchPayload = {
  readonly kind: 'passero-new-chat'
  readonly repoId: string
  readonly activate: boolean
  readonly start: NewChatStart
}
