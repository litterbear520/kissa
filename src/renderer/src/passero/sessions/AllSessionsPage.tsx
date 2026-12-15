import React, { useEffect, useMemo, useRef, useState } from 'react'
import { SquarePen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import { useShortcutKeyComboDetails } from '@/lib/keyboard/useShortcutLabel'
import { newChatEntriesShown, openNewChat } from '@/passero/home/new-chat-target'
import { passeroKeepsEmptyWorkspaces } from '@/passero/home/empty-workspace-policy'
import AiVaultPanel from '@/components/right-sidebar/ai-vault/panel/AiVaultPanel'
import type { AiVaultPanelHandle } from '@/components/right-sidebar/ai-vault/scope/ai-vault-panel-handle'
import { useAiVaultSearchFocusRequest } from '@/components/right-sidebar/ai-vault/search/use-ai-vault-search-focus-request'
import { SessionsPageHeader } from './SessionsPageHeader'
import {
  OnSessionsPageContext,
  SessionsPageStateContext,
  type SessionsWorkspaceStatus
} from './sessions-page'
import './passero-sessions.css'

let scopeChosen = false
const UNGROUPED_KEY = 'passero.sessions.ungrouped'

function readUngrouped(): boolean {
  try {
    return localStorage.getItem(UNGROUPED_KEY) !== 'false'
  } catch {
    return true
  }
}

function saveUngrouped(ungrouped: boolean): void {
  try {
    localStorage.setItem(UNGROUPED_KEY, String(ungrouped))
  } catch {
    // Without storage the choice lasts until the page closes.
  }
}

const leaveForWorkspace = (): void => useAppStore.getState().setActiveView('terminal')

export default function AllSessionsPage(): React.JSX.Element {
  const t = useTranslate()
  const panelRef = useRef<AiVaultPanelHandle>(null)
  const [status, setStatus] = useState<SessionsWorkspaceStatus>('active')
  const [ungrouped, setUngroupedState] = useState(readUngrouped)
  const pageState = useMemo(
    () => ({
      status,
      setStatus,
      ungrouped,
      setUngrouped: (next: boolean) => {
        saveUngrouped(next)
        setUngroupedState(next)
      }
    }),
    [status, ungrouped]
  )
  const sessionsPage = useMemo(() => ({ ungrouped }), [ungrouped])
  const [newSessionCombo] = useShortcutKeyComboDetails(
    passeroKeepsEmptyWorkspaces() ? 'chat.new' : 'workspace.create'
  )
  useAiVaultSearchFocusRequest(() => panelRef.current?.focusSearch('all'))
  useEffect(() => {
    if (!scopeChosen) {
      scopeChosen = true
      panelRef.current?.setScope('all')
    }
  }, [])

  return (
    <div data-passero-sessions-page="">
      <div data-passero-sessions-column="">
        <div data-passero-sessions-title="">
          <h1>{t('passero.sessions.title', 'All sessions')}</h1>
          <span className="flex-1" />
          {newChatEntriesShown() ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => openNewChat({ kind: 'default' })}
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
          ) : null}
        </div>
        <SessionsPageStateContext.Provider value={pageState}>
          <OnSessionsPageContext.Provider value={true}>
            <AiVaultPanel
              ref={panelRef}
              Header={SessionsPageHeader}
              workspaceStatus={status}
              sessionsPage={sessionsPage}
              onSessionOpened={leaveForWorkspace}
            />
          </OnSessionsPageContext.Provider>
        </SessionsPageStateContext.Provider>
      </div>
    </div>
  )
}
