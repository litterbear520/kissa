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
  } catch {
    // Without storage the close repeats next launch, which matches the new default anyway.
  }
}

// Profiles saved before Passero defaulted the right sidebar to closed get it closed once.
export function installRightSidebarClosedOnce(): () => void {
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
