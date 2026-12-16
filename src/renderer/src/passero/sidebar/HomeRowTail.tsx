import React from 'react'
import { AgentWorkingSpinner } from '@/components/agent/status/AgentWorkingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import { countRunning, countWaiting, itemsFor, useHomeStore } from '@/passero/projects/store'
import type { OwnerKey } from '@/passero/projects/model'

/** What a Router or Project row shows at its end: a spinner while a Worker runs, then how many wait on you. */
export function HomeRowTail({
  owner,
  unread = false
}: {
  owner: OwnerKey
  unread?: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const running = useHomeStore((s) => countRunning(itemsFor(s, owner)) > 0)
  const waiting = useHomeStore((s) => countWaiting(itemsFor(s, owner)))
  if (!running && waiting === 0 && !unread) {
    return null
  }
  return (
    <span data-passero-row-tail="">
      {running ? <AgentWorkingSpinner size={12} /> : null}
      {waiting > 0 ? (
        <span
          data-passero-waiting-count=""
          aria-label={t('passero.sidebar.waitingCount', '{{count}} waiting for you', {
            count: waiting
          })}
        >
          {waiting}
        </span>
      ) : null}
      {unread ? (
        <span data-passero-unread-dot="" aria-label={t('passero.sidebar.unread', 'Unread')} />
      ) : null}
    </span>
  )
}
