import { useEffect } from 'react'
import {
  ChecksPanelBody,
  useChecksPanelModel
} from '@/components/right-sidebar/checks-panel/ChecksPanel'
import { usePinnedChecksPanelHostTarget } from '@/lib/source-control/review/pull-request-tab'
import { appStoreActions } from '@/store/actions'

export default function DetailsChecksBody({
  worktreeId
}: {
  worktreeId: string
}): React.JSX.Element {
  const target = usePinnedChecksPanelHostTarget({ worktreeId, hostVisible: true })
  const model = useChecksPanelModel(target)
  // The sidebar's PR refresh keys on its Checks tab; reporting the review as on screen keeps it polled here.
  useEffect(() => {
    appStoreActions.setVisibleItemPageReviewWorktreeIds([worktreeId])
    return () => appStoreActions.setVisibleItemPageReviewWorktreeIds([])
  }, [worktreeId])
  return <ChecksPanelBody model={model} />
}
