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

export function openSessionsPage(): void {
  useAppStore.getState().setActiveView('sessions')
}
