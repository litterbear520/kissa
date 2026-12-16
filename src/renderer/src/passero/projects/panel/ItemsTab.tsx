import type React from 'react'
import { useState } from 'react'
import { Check, ChevronDown, Layers, Funnel, Search, X } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { ItemStatusIcon } from '../glyphs'
import {
  ITEM_GROUPS,
  projectKey,
  type Automation,
  type ItemStatus,
  type OwnerKey,
  type WorkItem
} from '../model'
import { groupItems, homeActions, useHomeStore } from '../store'
import { openWorkerTab } from '../navigation'
import { AutomationIcon } from './automation-icon'
import { ItemMenu } from './ItemMenu'
import { panelActions } from './panel-actions'
import { AgentMark, OwnerLine, PanelSwitch, useAgo, usePageItems } from './panel-parts'

const NO_AUTOMATIONS: Automation[] = []

function groupName(t: ReturnType<typeof useTranslate>, group: ItemStatus): string {
  switch (group) {
    case 'decide':
      return t('passero.homePanel.groups.decide', 'Needs you')
    case 'review':
      return t('passero.homePanel.groups.review', 'To review')
    case 'run':
      return t('passero.homePanel.groups.run', 'Working')
    case 'done':
      return t('passero.homePanel.groups.done', 'Resolved')
  }
}

export function ItemsTab({ owner }: { owner: OwnerKey }): React.JSX.Element {
  const t = useTranslate()
  const [query, setQuery] = useState('')
  const [hidden, setHidden] = useState<ItemStatus[]>([])
  const all = usePageItems(owner)
  const closedGroups = useHomeStore((s) => s.closedGroups)
  const selected = useHomeStore((s) => s.selected)
  const openTab = useHomeStore((s) => s.activeTab[owner])
  const shown = all.filter((i) => !hidden.includes(i.status) && (!query || i.title.includes(query)))
  const groups = groupItems(shown)
  return (
    <>
      <div className="scrollbar-sleek" data-hp="body" data-selecting={selected.length > 0}>
        <div data-hp="search">
          <Search size={13} />
          <input
            value={query}
            placeholder={t('passero.homePanel.searchWorkers', 'Search Workers')}
            onChange={(e) => setQuery(e.target.value)}
          />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                data-hp="ibtn"
                data-on={hidden.length > 0}
                aria-label={t('passero.homePanel.filter', 'Filter')}
              >
                <Funnel size={13} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[160px]">
              {ITEM_GROUPS.map((g) => (
                <DropdownMenuCheckboxItem
                  key={g}
                  checked={!hidden.includes(g)}
                  onSelect={(e) => e.preventDefault()}
                  onCheckedChange={(on) =>
                    setHidden((h) => (on ? h.filter((x) => x !== g) : [...h, g]))
                  }
                >
                  {groupName(t, g)}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {ITEM_GROUPS.map((g) => {
          const list = groups[g]
          if (list.length === 0) {
            return null
          }
          const closed = closedGroups.includes(g)
          return (
            <section key={g}>
              <GroupHeading
                label={groupName(t, g)}
                count={list.length}
                closed={closed}
                onToggle={() => homeActions.toggleGroup(g)}
              />
              {closed
                ? null
                : list.map((item) => (
                    <ItemRow
                      key={item.id}
                      item={item}
                      showOwner={owner === 'router'}
                      checked={selected.includes(item.id)}
                      open={openTab === item.id}
                    />
                  ))}
            </section>
          )
        })}
        {all.length === 0 ? (
          <div data-hp="empty">
            <Layers size={18} />
            <span>
              {t('passero.homePanel.emptyItems', 'Hand over a task and its Worker shows up here')}
            </span>
          </div>
        ) : null}
        <Automations owner={owner} />
      </div>
      {selected.length > 0 ? <SelectionBar ids={selected} /> : null}
    </>
  )
}

function GroupHeading({
  label,
  count,
  closed,
  onToggle
}: {
  label: string
  count: number
  closed: boolean
  onToggle: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      data-hp="grp"
      data-closed={closed}
      aria-expanded={!closed}
      onClick={onToggle}
    >
      {label} · {count}
      <ChevronDown size={11} />
    </button>
  )
}

function ItemRow({
  item,
  showOwner,
  checked,
  open
}: {
  item: WorkItem
  showOwner: boolean
  checked: boolean
  open: boolean
}): React.JSX.Element {
  const ago = useAgo()
  const done = item.status === 'done'
  return (
    <div
      data-hp="it"
      data-item={item.id}
      data-done={done}
      data-on={open}
      role="button"
      tabIndex={0}
      aria-current={open ? 'page' : undefined}
      onClick={() => openWorkerTab(item.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          openWorkerTab(item.id)
        }
      }}
    >
      <span data-hp="lead">
        <ItemStatusIcon status={item.status} />
        <span
          data-hp="cb"
          data-on={checked}
          role="checkbox"
          aria-checked={checked}
          onClick={(e) => {
            e.stopPropagation()
            homeActions.toggleSelected(item.id)
          }}
        >
          {checked ? <Check size={10} strokeWidth={3} /> : null}
        </span>
      </span>
      <div data-hp="tx">
        <div data-hp="t">
          <AgentMark item={item} />
          <span data-hp="nm">{item.title}</span>
        </div>
        {done || !item.summary ? null : <div data-hp="l2">{item.summary}</div>}
        {showOwner && !done ? (
          <div data-hp="ptag">
            <OwnerLine item={item} />
          </div>
        ) : null}
      </div>
      <span data-hp="tm">{ago(item.updatedAt)}</span>
      {item.unread ? <span data-hp="ud" /> : null}
      <ItemMenu item={item} hp="ibtn more" />
    </div>
  )
}

function Automations({ owner }: { owner: OwnerKey }): React.JSX.Element | null {
  const t = useTranslate()
  const [closed, setClosed] = useState(false)
  const list: Automation[] = useHomeStore((s) =>
    owner === 'router'
      ? (s.router?.automations ?? NO_AUTOMATIONS)
      : (s.projects.find((p) => projectKey(p.id) === owner)?.automations ?? NO_AUTOMATIONS)
  )
  if (list.length === 0) {
    return null
  }
  return (
    <section>
      <GroupHeading
        label={t('passero.homePanel.automations', 'Automations')}
        count={list.length}
        closed={closed}
        onToggle={() => setClosed(!closed)}
      />
      {closed
        ? null
        : list.map((a, i) => (
            <div key={a.name} data-hp="auto">
              <AutomationIcon icon={a.icon} />
              <span>{a.name}</span>
              <span data-hp="tm">{a.schedule}</span>
              <PanelSwitch
                checked={a.enabled}
                label={a.name}
                onChange={() => panelActions.toggleAutomation(owner, i)}
              />
            </div>
          ))}
    </section>
  )
}

function SelectionBar({ ids }: { ids: string[] }): React.JSX.Element {
  const t = useTranslate()
  return (
    <div data-hp="selbar">
      {t('passero.homePanel.selected', '{{count}} selected', { count: ids.length })}
      <button type="button" data-hp="btn" onClick={() => homeActions.resolve(ids)}>
        <Check size={13} />
        {t('passero.homePanel.resolve', 'Resolve')}
      </button>
      <button
        type="button"
        data-hp="ibtn"
        aria-label={t('passero.homePanel.clearSelection', 'Clear selection')}
        onClick={() => homeActions.clearSelected()}
      >
        <X size={13} />
      </button>
    </div>
  )
}
