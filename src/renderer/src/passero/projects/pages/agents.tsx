import { AgentVariantIcon } from '@/components/agent/icons/AgentVariantIcon'
import { isTuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent-config'

export const LEAD_AGENTS = ['claude', 'codex', 'antigravity'] as const

const AGENT_NAMES: Record<string, string> = {
  claude: 'Claude',
  codex: 'Codex',
  antigravity: 'Antigravity',
  gemini: 'Gemini',
  opencode: 'OpenCode',
  pi: 'Pi'
}

export function agentName(agent: string): string {
  return AGENT_NAMES[agent] ?? agent
}

export function AgentMark({ agent, size }: { agent: string; size: number }): React.JSX.Element {
  return isTuiAgent(agent) ? <AgentVariantIcon agent={agent} size={size} /> : <span />
}
