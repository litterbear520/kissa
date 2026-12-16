import { useTranslate } from '@/i18n/use-translate'
import React, { useMemo } from 'react'
import { SquareTerminal, X } from 'lucide-react'
import { useShallow } from '@/store/shallow'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { projectKey, type OwnerKey, type SessionRef, type Surface } from './model'
import { ItemStatusIcon, ProjectGlyph, RouterGlyph } from './glyphs'
import { closePageTab, showPageTab } from './navigation'
import { ownerOfRoute, useHomeStore } from './store'

type StripTab = {
  id: string
  ref: SessionRef | null
}

/** The tabs a Router or Project page draws on its workspaces' top strip: its own conversation, then each open Worker. */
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

/** Tab ids the page strip shows for this workspace, which the workspace's own strip then leaves out. */
export function usePageTabIdsIn(worktreeId: string): Set<string> {
  const { tabs } = usePageTabs()
  return useMemo(
    () =>
      new Set(
        tabs
          .filter((t) => t.ref?.worktreeId === worktreeId && t.ref.tabId)
          .map((t) => t.ref!.tabId!)
      ),
    [tabs, worktreeId]
  )
}

type ModelLike = {
  terminalTabs: readonly { id: string }[]
  agentSessionItems: readonly { id: string }[]
  tabBarOrder: readonly string[]
}

/** Passero: on a Router or Project page the conversation and Worker tabs live in the page strip, not twice. */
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

/** The visible id (terminal and browser: entity id; others: tab id) of the tab this group shows, while its
 *  workspace is the active one. */
export function useActiveVisibleTab(worktreeId: string, groupId: string): string | null {
  return useAppStoreFields(
    ['activeWorktreeId', 'groupsByWorktree', 'unifiedTabsByWorktree'],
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
      return tab.contentType === 'terminal' || tab.contentType === 'browser' ? tab.entityId : tab.id
    }
  )
}

/** Which page tab this group is showing right now: the page's own conversation or one of its open Workers. */
export function useShownPageTab(
  worktreeId: string,
  groupId: string
): { owner: OwnerKey; tabId: string } | null {
  const { owner, tabs } = usePageTabs()
  const active = useActiveVisibleTab(worktreeId, groupId)
  const preferred = useHomeStore((s) => (owner ? (s.activeTab[owner] ?? 'conv') : 'conv'))
  if (!owner || active === null) {
    return null
  }
  const matches = tabs.filter((t) => t.ref?.worktreeId === worktreeId && t.ref.tabId === active)
  const hit = matches.find((t) => t.id === preferred) ?? matches[0]
  return hit ? { owner, tabId: hit.id } : null
}

/** The page that draws on this group's strip: the Router or a Project, when this is the first group of a
 *  workspace the page owns. */
export function usePageOwnerHere(worktreeId: string, groupId: string): OwnerKey | null {
  const { owner, tabs } = usePageTabs()
  const firstGroup = useAppStoreKey(
    'groupsByWorktree',
    (groups) => groups[worktreeId]?.[0]?.id === groupId
  )
  return owner && firstGroup && tabs.some((t) => t.ref?.worktreeId === worktreeId) ? owner : null
}

/** Passero: the Router's or a Project's tabs, drawn first on the top strip of the workspaces the page owns. */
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
  const active = useActiveVisibleTab(worktreeId, groupId)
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
  if (!owner || !head || !firstGroup) {
    return null
  }
  const owns = tabs.some((t) => t.ref?.worktreeId === worktreeId)
  if (!owns) {
    return null
  }
  const isOn = (t: StripTab): boolean =>
    t.ref?.worktreeId === worktreeId && (t.ref.tabId === null || t.ref.tabId === active)
  return (
    <div className="flex min-w-0 shrink items-center gap-0.5 self-center overflow-x-auto pl-1.5 scrollbar-none">
      {tabs.map((t) => {
        const on = isOn(t)
        if (t.id === 'conv') {
          return (
            <button
              key="conv"
              type="button"
              data-hp-page-tab={on ? 'on' : ''}
              onClick={() => showPageTab(owner, 'conv')}
            >
              <SurfaceIcon surface={head.surface}>
                {head.glyph ? <ProjectGlyph glyph={head.glyph} /> : <RouterGlyph size={15} />}
              </SurfaceIcon>
              <span className="truncate">{head.name}</span>
            </button>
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
