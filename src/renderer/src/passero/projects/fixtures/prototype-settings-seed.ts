// The settings dialog's numbers as the Router/Projects prototype shows them; only the UI check loads it.
import type { OwnerKey } from '../model'
import { useHomeStore, workersOf } from '../store'
import { useSettingsStore, type UsageRow } from '../pages/settings-state'

const LEAD_TOKENS = 622000
const WORKER_TOKENS = [184000, 96000, 410000, 52000, 30000]

function usageOf(owner: OwnerKey, leadAgent: string): UsageRow[] {
  const workers = workersOf(useHomeStore.getState(), owner).filter((w) => w.kind === 'worker')
  return [
    { who: 'lead', agent: leadAgent, tokens: LEAD_TOKENS },
    ...workers
      .slice(0, WORKER_TOKENS.length)
      .map((w, i) => ({ who: w.id, agent: w.agent, tokens: WORKER_TOKENS[i] }))
  ]
}

/** Call after loadPrototypeSeed(): the usage rows name the seeded Workers. */
export function loadPrototypeSettingsSeed(now = Date.now()): void {
  const { router, projects } = useHomeStore.getState()
  const usage: Partial<Record<OwnerKey, UsageRow[]>> = {
    router: usageOf('router', router?.lead.agent ?? 'claude')
  }
  for (const p of projects) {
    usage[`project:${p.id}`] = usageOf(`project:${p.id}`, p.lead.agent)
  }
  const tidy = new Date(now)
  tidy.setHours(3, 12, 0, 0)
  useSettingsStore.setState({
    usage,
    memoryUpdatedAt: { 'project:p1': now - 14 * 60_000, 'project:p2': now - 50 * 60_000 },
    places: [
      { id: 'kvm', name: 'KVM', online: true, laptop: false },
      { id: 'mac', name: 'Mac', online: true, laptop: true },
      { id: 'win', name: 'Windows', online: false, laptop: true }
    ],
    router: {
      runsOn: 'kvm',
      role: '巧克力',
      instructionsFile: 'router/CLAUDE.md',
      instructions:
        '只负责对外交互和分派工作，不亲自干活。\n新工作 Accept 成 Task，明确指向已有工作的 Attach。\n派工一律经 router_route。',
      memoryFiles: 56,
      memoryBytes: 189 * 1024,
      lastTidy: { at: tidy.getTime(), savedBytes: 8 * 1024 }
    }
  })
}
