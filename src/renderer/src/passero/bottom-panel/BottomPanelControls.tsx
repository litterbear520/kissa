import type React from 'react'
import { Columns2, Maximize2, Minimize2, Plus, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useShortcutLabel } from '@/lib/keyboard/useShortcutLabel'
import { keepPaneFocusPressProps } from '@/lib/overlay-interaction/focus-keeping-press'
import { useAppStore } from '@/store'
import { closeBottomPanel, toggleBottomPanelMaximized } from './bottom-panel-state'
import {
  activePanelTab,
  killBottomPanelTerminal,
  newBottomPanelTerminal,
  splitBottomPanelTerminal
} from './bottom-panel-terminal-actions'

// Five 24 px buttons, a separator and the row's padding.
export const BOTTOM_PANEL_CONTROLS_WIDTH = 152

function ControlButton({
  label,
  onClick,
  disabled = false,
  children
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost-muted"
          size="icon-xs"
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
          {...keepPaneFocusPressProps}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

export function BottomPanelControls({
  worktreeId,
  maximized
}: {
  worktreeId: string
  maximized: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const toggleShortcut = useShortcutLabel('bottomPanel.toggle')
  const onTerminal = useAppStore(() => activePanelTab(worktreeId)?.tab?.contentType === 'terminal')
  return (
    <div
      className="absolute top-0 right-0 z-10 flex h-(--app-header-height) items-center gap-0.5 pr-2"
      style={{ width: BOTTOM_PANEL_CONTROLS_WIDTH }}
    >
      <ControlButton
        label={t('passero.bottomPanel.newTerminal', 'New terminal')}
        onClick={() => newBottomPanelTerminal(worktreeId)}
      >
        <Plus className="size-3.5" />
      </ControlButton>
      <ControlButton
        label={t('passero.bottomPanel.split', 'Split')}
        disabled={!onTerminal}
        onClick={() => splitBottomPanelTerminal(worktreeId)}
      >
        <Columns2 className="size-3.5" />
      </ControlButton>
      <ControlButton
        label={t('passero.bottomPanel.killTerminal', 'Delete terminal')}
        disabled={!onTerminal}
        onClick={() => killBottomPanelTerminal(worktreeId)}
      >
        <Trash2 className="size-3.5" />
      </ControlButton>
      <span aria-hidden className="mx-1 h-3.5 w-px bg-border" />
      <ControlButton
        label={
          maximized
            ? t('passero.bottomPanel.restore', 'Restore')
            : t('passero.bottomPanel.maximize', 'Maximize')
        }
        onClick={() => toggleBottomPanelMaximized(worktreeId)}
      >
        {maximized ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
      </ControlButton>
      <ControlButton
        label={
          toggleShortcut
            ? t('passero.bottomPanel.close', 'Close ({{shortcut}})', { shortcut: toggleShortcut })
            : t('passero.bottomPanel.closePlain', 'Close')
        }
        onClick={() => closeBottomPanel(worktreeId)}
      >
        <X className="size-3.5" />
      </ControlButton>
    </div>
  )
}
