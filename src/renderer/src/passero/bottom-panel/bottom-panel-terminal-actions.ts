import { useAppStore } from '@/store'
import { openNewTerminalTabInWorkspace } from '@/store/terminals/tabs/creation/terminal-active-workspace-creation'
import { requestActiveTerminalPaneSplit } from '@/components/tab-bar/pane-actions/request-active-terminal-pane-split'
import { closeTerminalTab } from '@/components/terminal/tab-lifecycle/terminal-tab-actions'
import { activePanelGroupId, dockOf } from './bottom-panel-store'

export function activePanelTab(worktreeId: string) {
  const dock = dockOf(worktreeId)
  if (!dock) {
    return null
  }
  const state = useAppStore.getState()
  const groupId = activePanelGroupId(worktreeId, dock)
  const activeTabId = state.groupsByWorktree[worktreeId]?.find(
    (group) => group.id === groupId
  )?.activeTabId
  return {
    groupId,
    tab: state.unifiedTabsByWorktree[worktreeId]?.find((tab) => tab.id === activeTabId) ?? null
  }
}

export function newBottomPanelTerminal(worktreeId: string): void {
  const active = activePanelTab(worktreeId)
  if (active) {
    void openNewTerminalTabInWorkspace(useAppStore.getState, worktreeId, active.groupId)
  }
}

export function splitBottomPanelTerminal(worktreeId: string): void {
  const tab = activePanelTab(worktreeId)?.tab
  if (tab?.contentType === 'terminal') {
    requestActiveTerminalPaneSplit({ tabId: tab.entityId, direction: 'vertical' })
  }
}

export function killBottomPanelTerminal(worktreeId: string): void {
  const tab = activePanelTab(worktreeId)?.tab
  if (tab?.contentType === 'terminal') {
    closeTerminalTab(tab.entityId, { reason: 'user' })
  }
}
