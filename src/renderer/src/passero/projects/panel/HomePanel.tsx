import type React from 'react'
import { Plus, Star } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { projectIdOf, type OwnerKey } from '../model'
import { countWaiting, homeActions, ownerOfRoute, useHomeStore, type RightTab } from '../store'
import { ItemsTab } from './ItemsTab'
import { panelActions } from './panel-actions'
import { usePageItems } from './panel-parts'
import { ChatsTab, ConnectorsTab, FilesTab, ReportView } from './SideTabs'
import './panel.css'

const NO_VIEWS: string[] = []

export function HomePanel({ trailing }: { trailing?: React.ReactNode }): React.JSX.Element | null {
  const owner = useHomeStore((s) => ownerOfRoute(s.route))
  if (!owner) {
    return null
  }
  return <PagePanel owner={owner} trailing={trailing} />
}

function usePanelTab(owner: OwnerKey): { shown: RightTab; view: string | null; views: string[] } {
  const tab = useHomeStore((s) => s.rightTab)
  const views = useHomeStore((s) => {
    const id = projectIdOf(owner)
    return id
      ? (s.projects.find((p) => p.id === id)?.views ?? NO_VIEWS)
      : (s.router?.views ?? NO_VIEWS)
  })
  const view = tab.startsWith('view:') && views.includes(tab.slice(5)) ? tab.slice(5) : null
  const shown: RightTab = tab.startsWith('view:') && !view ? 'items' : tab
  return { shown, view, views }
}

function PanelBody({ owner }: { owner: OwnerKey }): React.JSX.Element {
  const { shown, view } = usePanelTab(owner)
  return shown === 'items' ? (
    <ItemsTab owner={owner} />
  ) : shown === 'chats' ? (
    <ChatsTab owner={owner} />
  ) : shown === 'connectors' ? (
    <ConnectorsTab owner={owner} />
  ) : shown === 'files' ? (
    <FilesTab owner={owner} />
  ) : (
    <ReportView owner={owner} view={view ?? 'report'} />
  )
}

function PanelTabs({
  owner,
  trailing
}: {
  owner: OwnerKey
  trailing?: React.ReactNode
}): React.JSX.Element {
  const { shown, views } = usePanelTab(owner)
  return <Tabs owner={owner} tab={shown} views={views} trailing={trailing} />
}

function PagePanel({
  owner,
  trailing
}: {
  owner: OwnerKey
  trailing?: React.ReactNode
}): React.JSX.Element {
  return (
    <div data-hp="root" data-passero-home-panel="">
      <PanelTabs owner={owner} trailing={trailing} />
      <PanelBody owner={owner} />
    </div>
  )
}

export function HomePanelHeader({
  trailing
}: {
  trailing?: React.ReactNode
}): React.JSX.Element | null {
  const owner = useHomeStore((s) => ownerOfRoute(s.route))
  return owner ? (
    <div data-hp="root" data-hp-part="header">
      <PanelTabs owner={owner} trailing={trailing} />
    </div>
  ) : null
}

export function HomePanelBody(): React.JSX.Element | null {
  const owner = useHomeStore((s) => ownerOfRoute(s.route))
  return owner ? (
    <div data-hp="root" data-passero-home-panel="">
      <PanelBody owner={owner} />
    </div>
  ) : null
}

function Tabs({
  owner,
  tab,
  views,
  trailing
}: {
  owner: OwnerKey
  tab: RightTab
  views: string[]
  trailing?: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const waiting = countWaiting(usePageItems(owner))
  const fixed: [RightTab, string][] = [
    ['chats', t('passero.homePanel.tabs.chats', 'Chats')],
    ['connectors', t('passero.homePanel.tabs.connectors', 'Connectors')],
    ['files', t('passero.homePanel.tabs.files', 'Files')]
  ]
  const tabButton = (id: RightTab, label: React.ReactNode): React.JSX.Element => (
    <button
      key={id}
      type="button"
      role="tab"
      aria-selected={tab === id}
      data-hp="tab"
      data-on={tab === id}
      onClick={() => homeActions.setRightTab(id)}
    >
      {label}
    </button>
  )
  return (
    <div data-hp="tabs" role="tablist">
      {tabButton(
        'items',
        <>
          {t('passero.homePanel.tabs.items', 'Items')}
          {waiting ? <span data-hp="n">{waiting}</span> : null}
        </>
      )}
      {fixed.map(([id, label]) => tabButton(id, label))}
      {views.map((v) =>
        tabButton(
          `view:${v}`,
          v === 'report'
            ? t('passero.homePanel.tabs.report', 'Daily report')
            : t('passero.homePanel.tabs.week', 'Weekly report')
        )
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-hp="ibtn"
            aria-label={t('passero.homePanel.addView', 'Add view')}
          >
            <Plus size={14} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-[220px]">
          <DropdownMenuItem onSelect={() => panelActions.addView(owner)}>
            <Star />
            {t('passero.homePanel.customView', 'Custom view')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {trailing ? <div data-hp="trailing">{trailing}</div> : null}
    </div>
  )
}
