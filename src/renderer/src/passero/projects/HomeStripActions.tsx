import type React from 'react'
import { Settings } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { openHomeSettings } from './dialog-requests'
import { usePageOwnerHere } from './HomeTabStrip'
import { projectIdOf } from './model'

const ICON_BUTTON =
  'my-auto flex h-pill w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'

/** Passero: a Router or Project page's settings, at the right end of its top strip next to the pane's own ⋯.
 *  The Project's own actions (pin, rename, archive…) stay on its sidebar row's ⋯ and in these settings. */
export function HomeStripActions({
  worktreeId,
  groupId
}: {
  worktreeId: string
  groupId: string
}): React.JSX.Element | null {
  const t = useTranslate()
  const owner = usePageOwnerHere(worktreeId, groupId)
  if (!owner) {
    return null
  }
  const label = t('passero.homeStrip.settings', 'Settings')
  return (
    <button
      type="button"
      className={ICON_BUTTON}
      aria-label={label}
      title={label}
      onClick={() => openHomeSettings('general', projectIdOf(owner))}
    >
      <Settings className="size-4" />
    </button>
  )
}
