import type React from 'react'
import { useState } from 'react'
import { Ellipsis, Settings } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { ProjectSidebarMenu } from '../sidebar/ProjectSidebarMenu'
import { openHomeSettings } from './dialog-requests'
import { usePageOwnerHere } from './HomeTabStrip'
import { projectIdOf } from './model'
import { useHomeStore } from './store'

const ICON_BUTTON =
  'my-auto flex h-pill w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'

/** Passero: a Router or Project page's settings and ⋯ menu, at the right end of its top strip. */
export function HomeStripActions({
  worktreeId,
  groupId
}: {
  worktreeId: string
  groupId: string
}): React.JSX.Element | null {
  const t = useTranslate()
  const owner = usePageOwnerHere(worktreeId, groupId)
  const projectId = owner ? projectIdOf(owner) : null
  const project = useHomeStore((s) => s.projects.find((p) => p.id === projectId) ?? null)
  const [open, setOpen] = useState(false)
  if (!owner) {
    return null
  }
  const settingsLabel = t('passero.homeStrip.settings', 'Settings')
  return (
    <>
      <button
        type="button"
        className={ICON_BUTTON}
        aria-label={settingsLabel}
        title={settingsLabel}
        onClick={() => openHomeSettings('general', projectId)}
      >
        <Settings className="size-4" />
      </button>
      {project ? (
        <ProjectSidebarMenu
          project={project}
          open={open}
          onOpenChange={setOpen}
          triggerClassName={ICON_BUTTON}
        />
      ) : (
        <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className={ICON_BUTTON}
              aria-label={t('passero.homeStrip.routerMenu', 'Router actions')}
            >
              <Ellipsis className="size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={4} className="w-[200px]">
            <DropdownMenuItem onSelect={() => openHomeSettings('general', null)}>
              <Settings className="size-4" />
              {settingsLabel}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </>
  )
}
