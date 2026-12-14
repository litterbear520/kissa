import React, { useEffect, useMemo, useRef, useState } from 'react'
import { SquarePen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import { useShortcutKeyComboDetails } from '@/lib/keyboard/useShortcutLabel'
import { openWorkspaceCreationComposerWithTourHandoff } from '@/components/contextual-tours/workspace-creation-tour-handoff'
import AiVaultPanel from '@/components/right-sidebar/ai-vault/panel/AiVaultPanel'
import type { AiVaultPanelHandle } from '@/components/right-sidebar/ai-vault/scope/ai-vault-panel-handle'
import { useAiVaultSearchFocusRequest } from '@/components/right-sidebar/ai-vault/search/use-ai-vault-search-focus-request'
import { SessionsPageHeader } from './SessionsPageHeader'
import {
  RowClickOpensSessionContext,
  SessionsWorkspaceStatusContext,
  type SessionsWorkspaceStatus
} from './sessions-page'
import './passero-sessions.css'

let scopeChosen = false

export default function AllSessionsPage(): React.JSX.Element {
  const t = useTranslate()
  const panelRef = useRef<AiVaultPanelHandle>(null)
  const [status, setStatus] = useState<SessionsWorkspaceStatus>('active')
  const workspaceStatus = useMemo(() => ({ status, setStatus }), [status])
  const [newSessionCombo] = useShortcutKeyComboDetails('workspace.create')
  useAiVaultSearchFocusRequest(() => panelRef.current?.focusSearch('all'))
  useEffect(() => {
    if (!scopeChosen) {
      scopeChosen = true
      panelRef.current?.setScope('all')
    }
  }, [])
  // Resuming, jumping to a pane or opening a log changes what the workspace shows; show it.
  useEffect(
    () =>
      useAppStore.subscribe((state, previous) => {
        if (
          state.activeView === 'sessions' &&
          (state.activeTabId !== previous.activeTabId ||
            state.activeFileId !== previous.activeFileId ||
            state.activeTabType !== previous.activeTabType)
        ) {
          state.setActiveView('terminal')
        }
      }),
    []
  )

  return (
    <div className="passero-sessions-page">
      <div className="passero-sessions-column">
        <div className="passero-sessions-title">
          <h1>{t('passero.sessions.title', 'All sessions')}</h1>
          <span className="flex-1" />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={openWorkspaceCreationComposerWithTourHandoff}
          >
            <SquarePen className="size-3.5" />
            {t('passero.sidebar.newSession', 'New session')}
            {newSessionCombo ? (
              <ShortcutKeyCombo
                keys={newSessionCombo.keys}
                doubleTap={newSessionCombo.doubleTap}
                size="compact"
                className="ml-1"
              />
            ) : null}
          </Button>
        </div>
        <SessionsWorkspaceStatusContext.Provider value={workspaceStatus}>
          <RowClickOpensSessionContext.Provider value={true}>
            <AiVaultPanel ref={panelRef} Header={SessionsPageHeader} workspaceStatus={status} />
          </RowClickOpensSessionContext.Provider>
        </SessionsWorkspaceStatusContext.Provider>
      </div>
    </div>
  )
}
