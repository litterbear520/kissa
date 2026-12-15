import { useEffect } from 'react'
import {
  ChecksPanelBody,
  useChecksPanelModel
} from '@/components/right-sidebar/checks-panel/ChecksPanel'
import { useChecksPanelTerminalWorktree } from '@/components/right-sidebar/checks-panel/refresh/use-checks-panel-terminal-worktree'
import {
  isPullRequestTabVisibleForWorktree,
  type ChecksPanelHostTarget
} from '@/lib/source-control/review/pull-request-tab'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { useActiveWorktree } from '@/store/workspaces/selection/use-selected-worktree'

// The sidebar Checks tab's target, for a section that only mounts while it shows.
function useDetailsChecksTarget(): ChecksPanelHostTarget {
  const defaultActiveWorktree = useActiveWorktree()
  const { worktree: activeWorktree } = useChecksPanelTerminalWorktree({
    defaultActiveWorktree,
    isPanelVisible: true
  })
  const activeWorktreeId = activeWorktree?.id ?? null
  const hasVisiblePrTab = useAppStore((s) =>
    isPullRequestTabVisibleForWorktree(s, activeWorktreeId)
  )
  return {
    rightSidebarOpen: true,
    rightSidebarTab: 'checks',
    isPanelVisible: !hasVisiblePrTab,
    activeWorktree,
    activeWorktreeId
  }
}

export default function DetailsChecksBody(): React.JSX.Element {
  const target = useDetailsChecksTarget()
  const model = useChecksPanelModel(target)
  const worktreeId = target.activeWorktreeId
  // The sidebar's PR refresh keys on its Checks tab; reporting the review as on screen keeps it polled here.
  useEffect(() => {
    if (!worktreeId) {
      return
    }
    appStoreActions.setVisibleItemPageReviewWorktreeIds([worktreeId])
    return () => appStoreActions.setVisibleItemPageReviewWorktreeIds([])
  }, [worktreeId])
  return <ChecksPanelBody model={model} />
}
