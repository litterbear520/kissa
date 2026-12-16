import { AgentVariantIcon } from '@/components/agent/icons/AgentVariantIcon'
import { isTuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent-config'

// The agents that run a Lead in both chat and terminal, in the prototype's order.
export const LEAD_AGENTS = ['claude', 'codex', 'antigravity'] as const

const AGENT_NAMES: Record<string, string> = {
  claude: 'Claude',
  codex: 'Codex',
  antigravity: 'Antigravity',
  gemini: 'Gemini',
  opencode: 'OpenCode',
  pi: 'Pi'
}

// Effort names stay in English in every language, as the model picker shows them.
const EFFORT_NAMES: Record<string, string> = {
  minimal: 'Minimal',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra high',
  max: 'Max',
  ultra: 'Ultra',
  persistent: 'Persistent',
  ultracode: 'Ultracode'
}

export function agentName(agent: string): string {
  return AGENT_NAMES[agent] ?? agent
}

export function effortName(effort: string): string {
  return EFFORT_NAMES[effort] ?? effort
}

export function AgentMark({ agent, size }: { agent: string; size: number }): React.JSX.Element {
  return isTuiAgent(agent) ? <AgentVariantIcon agent={agent} size={size} /> : <span />
}
