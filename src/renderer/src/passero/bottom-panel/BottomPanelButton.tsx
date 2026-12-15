import type React from 'react'
import { PanelBottom } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useShortcutLabel } from '@/lib/keyboard/useShortcutLabel'
import { keepPaneFocusPressProps } from '@/lib/overlay-interaction/focus-keeping-press'
import { useAppStore } from '@/store'
import { bottomDockOf } from './bottom-panel-layout'
import { toggleBottomPanel } from './bottom-panel-state'
import { useBottomPanelStore } from './bottom-panel-store'
import { shownWorkspaceId } from './bottom-panel-shortcut'

export function BottomPanelButton(): React.JSX.Element | null {
  const t = useTranslate()
  const shortcut = useShortcutLabel('bottomPanel.toggle')
  const worktreeId = useAppStore((state) => state.activeWorktreeId)
  const layout = useAppStore((state) =>
    worktreeId ? state.layoutByWorktree[worktreeId] : undefined
  )
  const open = useBottomPanelStore((state) => {
    const record = worktreeId ? state.panels[worktreeId] : undefined
    return record?.open === true && bottomDockOf(layout, record.groupIds) !== null
  })
  if (!worktreeId) {
    return null
  }
  const label = t('passero.bottomPanel.title', 'Bottom panel')
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className={cn('sidebar-toggle relative', open && 'bg-accent text-foreground')}
          onClick={() => {
            const shown = shownWorkspaceId()
            if (shown) {
              toggleBottomPanel(shown)
            }
          }}
          {...keepPaneFocusPressProps}
          aria-label={label}
          aria-pressed={open}
        >
          <PanelBottom size={16} />
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {shortcut ? `${label} ${shortcut}` : label}
      </TooltipContent>
    </Tooltip>
  )
}
