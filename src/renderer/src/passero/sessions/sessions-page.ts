import { createContext, useContext } from 'react'
import { useAppStore } from '@/store/index'

export const RowClickOpensSessionContext = createContext(false)

export function useRowClickOpensSession(): boolean {
  return useContext(RowClickOpensSessionContext)
}

export type SessionsWorkspaceStatus = 'active' | 'archived'

export const SessionsWorkspaceStatusContext = createContext<{
  status: SessionsWorkspaceStatus
  setStatus: (status: SessionsWorkspaceStatus) => void
}>({ status: 'active', setStatus: () => {} })

export function openSessionsPage(): void {
  useAppStore.getState().setActiveView('sessions')
}
