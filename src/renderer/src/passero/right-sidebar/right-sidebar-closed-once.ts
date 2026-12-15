import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { useAppStore } from '@/store'

const CLOSED_ONCE_KEY = 'passero.rightSidebar.closedOnce'

function readClosedOnce(): boolean {
  try {
    return localStorage.getItem(CLOSED_ONCE_KEY) === '1'
  } catch {
    return true
  }
}

function writeClosedOnce(): void {
  try {
    localStorage.setItem(CLOSED_ONCE_KEY, '1')
  } catch {}
}

export function installRightSidebarClosedOnce(): () => void {
  // rightSidebarOpen syncs to the host, so a new web client's empty storage must not close the desktop's sidebar.
  if (isWebClientLocation()) {
    return () => {}
  }
  let unsubscribe: (() => void) | null = null
  const closeOnce = (): boolean => {
    const state = useAppStore.getState()
    if (!state.persistedUIReady) {
      return false
    }
    if (!readClosedOnce()) {
      state.setRightSidebarOpen(false)
      if (state.rightSidebarOpenBeforeBots !== null) {
        useAppStore.setState({ rightSidebarOpenBeforeBots: false })
      }
      writeClosedOnce()
    }
    return true
  }
  if (closeOnce()) {
    return () => {}
  }
  unsubscribe = useAppStore.subscribe(() => {
    if (closeOnce()) {
      unsubscribe?.()
      unsubscribe = null
    }
  })
  return () => unsubscribe?.()
}
