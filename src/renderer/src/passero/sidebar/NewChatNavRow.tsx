import React from 'react'
import { SquarePen } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { useShortcutKeyComboDetails } from '@/lib/keyboard/useShortcutLabel'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { openWorkspaceCreationComposerWithTourHandoff } from '@/components/contextual-tours/workspace-creation-tour-handoff'
import { SIDEBAR_NAV_DIMMED_ICON_CLASS_NAME } from '@/components/sidebar/chrome/sidebar-nav-controls'
import './passero-sidebar.css'

/** First row of the sidebar list: starts a new session the way ⌘N does. */
export function NewChatNavRow(): React.JSX.Element {
  const t = useTranslate()
  const combos = useShortcutKeyComboDetails('workspace.create')
  return (
    <button
      type="button"
      onClick={openWorkspaceCreationComposerWithTourHandoff}
      className="group flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] font-medium tracking-tight text-worktree-sidebar-foreground transition-colors hover:bg-worktree-sidebar-foreground/8"
    >
      <SquarePen
        className={`size-4 shrink-0 ${SIDEBAR_NAV_DIMMED_ICON_CLASS_NAME}`}
        strokeWidth={1.75}
      />
      <span className="flex-1">{t('passero.sidebar.newSession', 'New session')}</span>
      <span className="pointer-events-none hidden shrink-0 items-center gap-1 group-hover:flex group-focus-visible:flex">
        {combos.map((combo) => (
          <ShortcutKeyCombo
            key={combo.keys.join('-')}
            keys={combo.keys}
            doubleTap={combo.doubleTap}
            className="inline-flex gap-0.5"
            keyCapClassName="min-w-4 border-worktree-sidebar-border/80 bg-worktree-sidebar-foreground/8 px-1 py-px text-[9px] text-worktree-sidebar-foreground/55 shadow-none"
            separatorClassName="text-[9px] text-worktree-sidebar-foreground/45"
          />
        ))}
      </span>
    </button>
  )
}
