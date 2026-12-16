import { useTranslate } from '@/i18n/use-translate'
import React, { useMemo, useState } from 'react'
import { SquareTerminal, X } from 'lucide-react'
import { useShallow } from '@/store/shallow'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { parsePaneKey } from '../../../../shared/workspace-layout/stable-pane-id'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { projectKey, type OwnerKey, type SessionRef, type Surface } from './model'
import { ItemStatusIcon, ProjectGlyph, RouterGlyph } from './glyphs'
import { closePageTab, showPageTab, tabOfSession } from './navigation'
import { ownerOfRoute, useHomeStore } from './store'
import { ProjectSidebarMenu } from '../sidebar/ProjectSidebarMenu'

type StripTab = {
  id: string
  ref: SessionRef | null
}

export function usePageTabs(): { owner: OwnerKey | null; tabs: StripTab[] } {
  const route = useHomeStore((s) => s.route)
  const router = useHomeStore((s) => s.router)
  const projects = useHomeStore((s) => s.projects)
  const pageTabs = useHomeStore((s) => s.tabs)
  const items = useHomeStore((s) => s.items)
  return useMemo(() => {
    const owner = ownerOfRoute(route)
    if (!owner) {
      return { owner: null, tabs: [] }
    }
    const conv =
      owner === 'router'
        ? (router?.session ?? null)
        : (projects.find((p) => projectKey(p.id) === owner)?.leadSession ?? null)
    const tabs: StripTab[] = [{ id: 'conv', ref: conv }]
    for (const t of pageTabs[owner] ?? []) {
      tabs.push({ id: t.id, ref: items[t.id]?.session ?? null })
    }
    return { owner, tabs }
  }, [route, router, projects, pageTabs, items])
}

export function usePageTabIdsIn(worktreeId: string): Set<string> {
  const { tabs } = usePageTabs()
  const here = useAppStoreKey('unifiedTabsByWorktree', (m) => m[worktreeId])
  return useMemo(() => {
    const ids = new Set<string>()
    for (const t of tabs) {
      const tab =
        t.ref?.worktreeId === worktreeId ? tabOfSession({ [worktreeId]: here ?? [] }, t.ref) : null
      if (tab) {
        ids.add(tab.id)
        ids.add(tab.entityId)
      }
    }
    return ids
  }, [tabs, here, worktreeId])
}

type ModelLike = {
  terminalTabs: readonly { id: string }[]
  agentSessionItems: readonly { id: string }[]
  tabBarOrder: readonly string[]
}

export function useWithoutPageTabs<M extends ModelLike>(model: M, worktreeId: string): M {
  const hidden = usePageTabIdsIn(worktreeId)
  return useMemo(() => {
    if (hidden.size === 0) {
      return model
    }
    return {
      ...model,
      terminalTabs: model.terminalTabs.filter((t) => !hidden.has(t.id)),
      agentSessionItems: model.agentSessionItems.filter((t) => !hidden.has(t.id)),
      tabBarOrder: model.tabBarOrder.filter((id) => !hidden.has(id))
    }
  }, [hidden, model])
}

function SurfaceIcon({
  surface,
  children
}: {
  surface: Surface
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <span className="relative inline-flex flex-none mr-0.5">
      {children}
      {surface === 'terminal' ? (
        <span className="absolute -right-1.5 -bottom-1 inline-flex rounded-[3px] bg-background px-px text-muted-foreground">
          <SquareTerminal size={8} />
        </span>
      ) : null}
    </span>
  )
}

// The group's front tab and, for a terminal, its focused pane: "<tab id>\n<leaf id>".
function useFrontTab(worktreeId: string, groupId: string): string | null {
  return useAppStoreFields(
    ['activeWorktreeId', 'groupsByWorktree', 'unifiedTabsByWorktree', 'terminalLayoutsByTabId'],
    (s) => {
      if (s.activeWorktreeId !== worktreeId) {
        return null
      }
      const group = s.groupsByWorktree[worktreeId]?.find((g) => g.id === groupId)
      const tab = group?.activeTabId
        ? s.unifiedTabsByWorktree[worktreeId]?.find((t) => t.id === group.activeTabId)
        : null
      if (!tab) {
        return null
      }
      const leaf =
        tab.contentType === 'terminal'
          ? (s.terminalLayoutsByTabId[tab.entityId]?.activeLeafId ?? '')
          : ''
      return `${tab.id}\n${leaf}`
    }
  )
}

const leafOf = (ref: SessionRef | null): string | null =>
  (ref?.paneKey && parsePaneKey(ref.paneKey)?.leafId) || null

/** The page tab drawn in this group: the one whose Orca tab is in front, told apart inside a split by its pane. */
export function useShownPageTab(
  worktreeId: string,
  groupId: string
): { owner: OwnerKey; tabId: string } | null {
  const { owner, tabs } = usePageTabs()
  const front = useFrontTab(worktreeId, groupId)
  const here = useAppStoreKey('unifiedTabsByWorktree', (m) => m[worktreeId])
  const preferred = useHomeStore((s) => (owner ? (s.activeTab[owner] ?? 'conv') : 'conv'))
  if (!owner || front === null) {
    return null
  }
  const [frontTab, frontLeaf] = front.split('\n')
  const inFront = tabs.filter(
    (t) =>
      t.ref?.worktreeId === worktreeId &&
      tabOfSession({ [worktreeId]: here ?? [] }, t.ref)?.id === frontTab
  )
  const onLeaf = inFront.filter((t) => leafOf(t.ref) === frontLeaf)
  const matches = onLeaf.length > 0 ? onLeaf : inFront
  const hit = matches.find((t) => t.id === preferred) ?? matches[0]
  return hit ? { owner, tabId: hit.id } : null
}

export function usePageOwnerHere(worktreeId: string, groupId: string): OwnerKey | null {
  const { owner, tabs } = usePageTabs()
  const firstGroup = useAppStoreKey(
    'groupsByWorktree',
    (groups) => groups[worktreeId]?.[0]?.id === groupId
  )
  return owner && firstGroup && tabs.some((t) => t.ref?.worktreeId === worktreeId) ? owner : null
}

export function HomeTabStrip({
  worktreeId,
  groupId
}: {
  worktreeId: string
  groupId: string
}): React.JSX.Element | null {
  const tr = useTranslate()
  const { owner, tabs } = usePageTabs()
  const firstGroup = useAppStoreKey(
    'groupsByWorktree',
    (groups) => groups[worktreeId]?.[0]?.id === groupId
  )
  const shown = useShownPageTab(worktreeId, groupId)
  const head = useHomeStore(
    useShallow((s) => {
      if (!owner) {
        return null
      }
      if (owner === 'router') {
        return { name: 'Router', glyph: null, surface: s.router?.lead.surface ?? 'terminal' }
      }
      const p = s.projects.find((x) => projectKey(x.id) === owner)
      return p ? { name: p.name, glyph: p.glyph, surface: p.lead.surface } : null
    })
  )
  const items = useHomeStore((s) => s.items)
  const project = useHomeStore((s) => s.projects.find((p) => projectKey(p.id) === owner))
  const [menuOpen, setMenuOpen] = useState(false)
  if (!owner || !head || !firstGroup) {
    return null
  }
  const owns = tabs.some((t) => t.ref?.worktreeId === worktreeId)
  if (!owns) {
    return null
  }
  const isOn = (t: StripTab): boolean => shown?.tabId === t.id
  return (
    <div
      role="tablist"
      className="flex min-w-0 shrink items-center gap-0.5 self-center overflow-x-auto pl-1.5 scrollbar-none"
    >
      {tabs.map((t) => {
        const on = isOn(t)
        if (t.id === 'conv') {
          return (
            <div
              key="conv"
              role="tab"
              tabIndex={0}
              aria-selected={on}
              data-hp-page-tab={on ? 'on' : ''}
              onClick={() => showPageTab(owner, 'conv')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  showPageTab(owner, 'conv')
                }
              }}
            >
              <SurfaceIcon surface={head.surface}>
                {head.glyph ? <ProjectGlyph glyph={head.glyph} /> : <RouterGlyph size={15} />}
              </SurfaceIcon>
              <span className="truncate">{head.name}</span>
              {project ? (
                <ProjectSidebarMenu
                  project={project}
                  open={menuOpen}
                  onOpenChange={setMenuOpen}
                  place="tab"
                />
              ) : null}
            </div>
          )
        }
        const item = items[t.id]
        if (!item) {
          return null
        }
        return (
          <div
            key={t.id}
            role="tab"
            tabIndex={0}
            aria-selected={on}
            data-hp-page-tab={on ? 'on' : ''}
            onClick={() => showPageTab(owner, t.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                showPageTab(owner, t.id)
              }
            }}
          >
            <SurfaceIcon surface={item.surface}>
              {item.kind === 'router-ask' ? (
                <RouterGlyph size={13} />
              ) : (
                <AgentTypeIcon agentType={item.agent} size={13} />
              )}
            </SurfaceIcon>
            <span className="truncate">{item.title}</span>
            <ItemStatusIcon status={item.status} size={12} />
            <button
              type="button"
              data-hp-page-tab-x=""
              aria-label={tr('passero.homePanel.closeTab', 'Close tab')}
              onClick={(e) => {
                e.stopPropagation()
                closePageTab(owner, t.id)
              }}
            >
              <X size={12} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
