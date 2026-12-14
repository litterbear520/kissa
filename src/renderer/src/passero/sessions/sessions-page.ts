import { createContext } from 'react'
import { useAppStore } from '@/store/index'

export const OnSessionsPageContext = createContext(false)

export type SessionsWorkspaceStatus = 'active' | 'archived'

export const SessionsPageStateContext = createContext<{
  status: SessionsWorkspaceStatus
  setStatus: (status: SessionsWorkspaceStatus) => void
  ungrouped: boolean
  setUngrouped: (ungrouped: boolean) => void
}>({ status: 'active', setStatus: () => {}, ungrouped: true, setUngrouped: () => {} })

// A click inside a session's details that opens a tab or file shows the workspace it opened in.
export function leaveWhenUserOpens(): void {
  const before = useAppStore.getState()
  const stop = useAppStore.subscribe((state) => {
    if (
      state.activeView === 'sessions' &&
      (state.activeTabId !== before.activeTabId || state.activeFileId !== before.activeFileId)
    ) {
      stop()
      state.setActiveView('terminal')
    }
  })
  setTimeout(stop, 3000)
}

export function openSessionsPage(): void {
  useAppStore.getState().setActiveView('sessions')
}
