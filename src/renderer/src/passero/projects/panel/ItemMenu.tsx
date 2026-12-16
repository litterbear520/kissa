import type React from 'react'
import { Check, Layers, MoreHorizontal, Undo2 } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { ProjectGlyph } from '../glyphs'
import type { WorkItem } from '../model'
import { homeActions } from '../store'
import { useLiveProjects } from './panel-parts'

/** An item's ⋯ menu: resolve or reopen, and for a Router Worker, move it into a Project. */
export function ItemMenu({
  item,
  hp,
  iconSize = 14
}: {
  item: WorkItem
  /** The trigger's look, as panel.css data-hp words. */
  hp: string
  iconSize?: number
}): React.JSX.Element {
  const t = useTranslate()
  const projects = useLiveProjects()
  const movable = item.owner === 'router' && item.kind !== 'router-ask'
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-hp={hp}
          aria-label={t('passero.homePanel.more', 'More')}
          onClick={(e) => e.stopPropagation()}
        >
          <MoreHorizontal size={iconSize} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="min-w-[220px]"
        onClick={(e) => e.stopPropagation()}
      >
        {movable ? (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Layers />
              {t('passero.homePanel.moveTo', 'Move to Project…')}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              {projects.map((p) => (
                <DropdownMenuItem
                  key={p.id}
                  onSelect={() => homeActions.moveToProject(item.id, p.id)}
                >
                  <ProjectGlyph glyph={p.glyph} />
                  {p.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        ) : null}
        {item.status === 'done' ? (
          <DropdownMenuItem onSelect={() => homeActions.reopen(item.id)}>
            <Undo2 />
            {t('passero.homePanel.reopen', 'Reopen')}
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onSelect={() => homeActions.resolve([item.id])}>
            <Check />
            {t('passero.homePanel.resolve', 'Resolve')}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
