import type React from 'react'
import { useMemo } from 'react'
import { Clock, Home } from 'lucide-react'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { BotAppBrandLogo } from '@/components/bots/apps/BotAppBrandLogo'
import { Switch } from '@/components/ui/switch'
import { useTranslate } from '@/i18n/use-translate'
import { useNow } from '@/lib/window-activity/use-now'
import { isTuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent-config'
import { ProjectGlyph, RouterGlyph } from '../glyphs'
import { projectIdOf, type OwnerKey, type Project, type WorkItem } from '../model'
import { itemsFor, liveProjects, useHomeStore } from '../store'
import './panel.css'

const MINUTE = 60_000
// A brand name, drawn as QQ's own lettered tile.
const QQ_MARK = 'QQ'

/** "现在", "3分钟", "2小时", "昨天", "3天": the prototype's short relative times. */
export function useAgo(): (at: number) => string {
  const t = useTranslate()
  const now = useNow(MINUTE)
  return (at) => {
    const minutes = Math.max(0, Math.round((now - at) / MINUTE))
    if (minutes < 1) {
      return t('passero.homePanel.time.now', 'now')
    }
    if (minutes < 60) {
      return t('passero.homePanel.time.minutes', '{{count}}m', { count: minutes })
    }
    const hours = Math.round(minutes / 60)
    if (hours < 24) {
      return t('passero.homePanel.time.hours', '{{count}}h', { count: hours })
    }
    const days = Math.round(hours / 24)
    return days === 1
      ? t('passero.homePanel.time.yesterday', 'yesterday')
      : t('passero.homePanel.time.days', '{{count}}d', { count: days })
  }
}

/** The items a page lists: the Router's own plus every live Project's, or one Project's. */
export function usePageItems(owner: OwnerKey): WorkItem[] {
  const items = useHomeStore((s) => s.items)
  const workers = useHomeStore((s) => s.workers)
  const projects = useHomeStore((s) => s.projects)
  return useMemo(
    () => itemsFor({ items, workers, projects }, owner),
    [items, workers, projects, owner]
  )
}

export function useLiveProjects(): Project[] {
  const projects = useHomeStore((s) => s.projects)
  return useMemo(() => liveProjects({ projects }), [projects])
}

/** "Router", "Router · repo", or the Project's name, with its mark. */
export function OwnerLine({ item }: { item: WorkItem }): React.JSX.Element {
  const label = useOwnerLabel(item)
  const project = useOwnerProject(item.owner)
  return (
    <>
      {project ? <ProjectGlyph glyph={project.glyph} /> : <RouterGlyph size={13} />}
      {label}
    </>
  )
}

function useOwnerProject(owner: OwnerKey): Project | undefined {
  const projects = useHomeStore((s) => s.projects)
  const id = projectIdOf(owner)
  return id ? projects.find((p) => p.id === id) : undefined
}

export function useOwnerLabel(item: WorkItem): string {
  const project = useOwnerProject(item.owner)
  if (project) {
    return project.name
  }
  return item.kind === 'router-ask' || !item.repo ? 'Router' : `Router · ${item.repo}`
}

/** A Worker's agent logo; the Router's own question shows the Router's mark. */
export function AgentMark({
  item,
  size = 13
}: {
  item: WorkItem
  size?: number
}): React.JSX.Element {
  return item.kind === 'router-ask' ? (
    <RouterGlyph size={size} />
  ) : (
    <AgentIcon
      agent={isTuiAgent(item.agent) ? item.agent : null}
      size={size}
      className="shrink-0"
    />
  )
}

/** A chat's or connector's source: a brand mark, QQ's lettered tile, the clock for automations, home for the main chat. */
export function SourceMark({ source, size }: { source: string; size: number }): React.JSX.Element {
  if (source === 'qq') {
    return (
      <span data-hp="qq" style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}>
        {QQ_MARK}
      </span>
    )
  }
  if (source === 'timer' || source === 'home') {
    const Icon = source === 'home' ? Home : Clock
    return (
      <span data-hp="brand" data-source={source} style={{ width: size, height: size }}>
        <Icon size={size - 2} strokeWidth={1.7} />
      </span>
    )
  }
  return (
    <span data-hp="brand" data-source={source} style={{ width: size, height: size }}>
      <BotAppBrandLogo app={{ id: source }} size="xs" />
    </span>
  )
}

export function PanelSwitch({
  checked,
  onChange,
  label
}: {
  checked: boolean
  onChange: () => void
  label: string
}): React.JSX.Element {
  return (
    <span data-hp="sw" onClick={(e) => e.stopPropagation()}>
      <Switch size="compact" checked={checked} onCheckedChange={onChange} aria-label={label} />
    </span>
  )
}
