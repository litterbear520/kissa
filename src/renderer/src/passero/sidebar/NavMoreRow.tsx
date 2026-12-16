import React, { useEffect, useState } from 'react'
import { Ellipsis, LayoutDashboard, SlidersHorizontal } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { SIDEBAR_NAV_DIMMED_ICON_CLASS_NAME } from '@/components/sidebar/chrome/sidebar-nav-controls'
import { shouldShowAgentDashboardButton } from '@/components/sidebar/chrome/SidebarNav'
import { resolveAgentDashboardMode } from '@/components/dashboard/settings/agent-dashboard-open-mode'
import { DashboardBucketCounts } from '@/components/dashboard/sidebar/AgentDashboardSidebarEntry'
import { useAgentBucketCounts } from '@/components/dashboard/bucket-counts/useAgentBucketCounts'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { EditSidebarDialog } from './EditSidebarDialog'
import { moveEntriesToMoreOnce, NAV_ENTRIES } from './nav-entries'
import './passero-sidebar.css'

const ICON_CLASS = 'size-4 shrink-0'

export function NavMoreRow(): React.JSX.Element {
  const t = useTranslate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const settingsLoaded = useAppStoreKey('settings', (settings) => settings != null)
  const dashboard = useAppStoreKey('settings', shouldShowAgentDashboardButton)
  useEffect(() => {
    if (settingsLoaded && !isWebClientLocation()) {
      moveEntriesToMoreOnce()
    }
  }, [settingsLoaded])
  return (
    <>
      <DropdownMenu modal={false} open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-passero-more-row=""
            className="group flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] font-medium tracking-tight text-worktree-sidebar-foreground transition-colors hover:bg-worktree-sidebar-foreground/8 data-[state=open]:bg-worktree-sidebar-foreground/8"
          >
            <Ellipsis
              className={`${ICON_CLASS} ${SIDEBAR_NAV_DIMMED_ICON_CLASS_NAME}`}
              strokeWidth={1.75}
            />
            <span className="flex-1">{t('passero.sidebar.more', 'More')}</span>
            {dashboard ? <DashboardCounts /> : null}
          </button>
        </DropdownMenuTrigger>
        {menuOpen ? <MoreMenuContent onEditSidebar={() => setEditOpen(true)} /> : null}
      </DropdownMenu>
      {editOpen ? <EditSidebarDialog onClose={() => setEditOpen(false)} /> : null}
    </>
  )
}

function MoreMenuContent({ onEditSidebar }: { onEditSidebar: () => void }): React.JSX.Element {
  const t = useTranslate()
  const settings = useAppStoreKey('settings')
  const dashboard = shouldShowAgentDashboardButton(settings)
  return (
    <DropdownMenuContent align="start" sideOffset={4} className="w-[220px]">
      {NAV_ENTRIES.filter((entry) => !entry.isRow(settings)).map((entry) => (
        <DropdownMenuItem
          key={entry.id}
          onSelect={entry.open}
          data-contextual-tour-target={entry.tourTarget}
        >
          <entry.icon className={ICON_CLASS} strokeWidth={1.75} />
          {entry.label(t)}
        </DropdownMenuItem>
      ))}
      {dashboard ? (
        <DropdownMenuItem onSelect={openAgentDashboard}>
          <LayoutDashboard className={ICON_CLASS} strokeWidth={1.75} />
          <span className="flex-1">{t('dashboard.sidebar.dashboardLabel', 'Agent Dashboard')}</span>
          <DashboardCounts />
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={onEditSidebar}>
        <SlidersHorizontal className={ICON_CLASS} strokeWidth={1.75} />
        {t('passero.sidebar.editSidebar', 'Edit sidebar…')}
      </DropdownMenuItem>
    </DropdownMenuContent>
  )
}

function DashboardCounts(): React.JSX.Element {
  const counts = useAgentBucketCounts()
  const showIdle = useAppStoreKey(
    'settings',
    (settings) => settings?.experimentalAgentDashboardShowIdle === true
  )
  return <DashboardBucketCounts counts={counts} showIdle={showIdle} />
}

function openAgentDashboard(): void {
  const state = useAppStore.getState()
  if (resolveAgentDashboardMode(state.settings) === 'popout') {
    void window.api.dashboard.openPopout()
  } else {
    state.setAgentDashboardDrawerOpen(!state.agentDashboardDrawerOpen)
  }
}
