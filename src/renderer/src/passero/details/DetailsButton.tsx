import type React from 'react'
import { List } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { getActiveChecksStatus } from '@/components/right-sidebar/checks-panel/status/active-checks-status'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { cn } from '@/lib/class-names'
import { keepPaneFocusPressProps } from '@/lib/overlay-interaction/focus-keeping-press'
import { pressDetailsButton, useDetailsPanelOpen } from './details-state'

export function DetailsButton(): React.JSX.Element {
  const t = useTranslate()
  const shown = useDetailsPanelOpen()
  // The Checks tab's failure dot moved here with Checks, shown where the tab strip showed it.
  const checksFailing = useAppStore(
    (s) => s.rightSidebarOpen && !shown && getActiveChecksStatus(s) === 'failure'
  )
  const label = t('passero.details.title', 'Details')
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className={cn('sidebar-toggle relative', shown && 'bg-accent text-foreground')}
          onClick={() => pressDetailsButton(shown)}
          {...keepPaneFocusPressProps}
          aria-label={label}
          aria-pressed={shown}
        >
          <List size={16} />
          {checksFailing ? (
            <span
              aria-hidden
              className="absolute top-1 right-1.5 size-[7px] rounded-full bg-destructive"
            />
          ) : null}
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
