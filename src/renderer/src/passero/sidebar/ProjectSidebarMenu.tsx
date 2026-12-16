import React from 'react'
import { Archive, Ellipsis, Eye, Pencil, Pin, PinOff, Settings, Trash2 } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import type { Project } from '@/passero/projects/model'
import { homeActions } from '@/passero/projects/store'
import { openHomeSettings } from '@/passero/projects/dialog-requests'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'

type MenuAction = {
  key: string | null
  icon: React.ComponentType<{ className?: string }>
  label: string
  run: () => void
  destructive?: boolean
  separatorBefore?: boolean
}

/** The Project's ⋯ menu: on its sidebar row, or after its name in its page's first tab, where the gear is Settings. */
export function ProjectSidebarMenu({
  project,
  open,
  onOpenChange,
  place = 'row'
}: {
  project: Project
  open: boolean
  onOpenChange: (open: boolean) => void
  place?: 'row' | 'tab'
}): React.JSX.Element {
  const t = useTranslate()
  const confirm = useConfirmationDialog()
  const deleteProject = async (): Promise<void> => {
    const confirmed = await confirm({
      title: t('passero.sidebar.deleteProjectTitle', 'Delete {{name}}?', { name: project.name }),
      confirmLabel: t('passero.sidebar.delete', 'Delete'),
      confirmVariant: 'destructive'
    })
    if (confirmed) {
      homeActions.requestDelete(project.id)
    }
  }
  const actions: MenuAction[] = [
    project.pinned
      ? {
          key: 'P',
          icon: PinOff,
          label: t('passero.sidebar.unpin', 'Unpin'),
          run: () => homeActions.setPinned(project.id, false)
        }
      : {
          key: 'P',
          icon: Pin,
          label: t('passero.sidebar.pin', 'Pin'),
          run: () => homeActions.setPinned(project.id, true)
        },
    {
      key: 'U',
      icon: Eye,
      label: t('passero.sidebar.markUnread', 'Mark as unread'),
      run: () => homeActions.markUnread(project.id)
    },
    {
      key: 'R',
      icon: Pencil,
      label: t('passero.sidebar.rename', 'Rename'),
      run: () => openHomeSettings('general', project.id)
    },
    ...(place === 'row'
      ? [
          {
            key: 'S',
            icon: Settings,
            label: t('passero.sidebar.settings', 'Settings'),
            run: () => openHomeSettings('general', project.id)
          }
        ]
      : []),
    {
      key: 'A',
      icon: Archive,
      label: t('passero.sidebar.archive', 'Archive'),
      run: () => homeActions.setArchived(project.id, true),
      separatorBefore: true
    },
    {
      key: null,
      icon: Trash2,
      label: t('passero.sidebar.delete', 'Delete'),
      run: () => void deleteProject(),
      destructive: true
    }
  ]
  const runKey = (event: React.KeyboardEvent): void => {
    if (event.metaKey || event.ctrlKey || event.altKey) {
      return
    }
    const action = actions.find((a) => a.key === event.key.toUpperCase())
    if (action) {
      event.preventDefault()
      onOpenChange(false)
      action.run()
    }
  }
  return (
    <DropdownMenu modal={false} open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          {...(place === 'row'
            ? { 'data-passero-row-more': '' }
            : { 'data-passero-tab-more': '', 'data-hp-page-tab-x': '' })}
          aria-label={t('passero.sidebar.projectActions', 'Project actions')}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <Ellipsis className="size-3.5" />
        </button>
      </DropdownMenuTrigger>
      {open ? (
        <DropdownMenuContent
          align="end"
          sideOffset={4}
          className="w-[220px]"
          onKeyDown={runKey}
          onClick={(event) => event.stopPropagation()}
        >
          {actions.map((action) => (
            <React.Fragment key={action.label}>
              {action.separatorBefore ? <DropdownMenuSeparator /> : null}
              <DropdownMenuItem
                variant={action.destructive ? 'destructive' : 'default'}
                onSelect={action.run}
              >
                <action.icon className="size-4 shrink-0" />
                {action.label}
                {action.key ? (
                  <DropdownMenuShortcut>
                    <kbd data-passero-menu-key="">{action.key}</kbd>
                  </DropdownMenuShortcut>
                ) : null}
              </DropdownMenuItem>
            </React.Fragment>
          ))}
        </DropdownMenuContent>
      ) : null}
    </DropdownMenu>
  )
}
