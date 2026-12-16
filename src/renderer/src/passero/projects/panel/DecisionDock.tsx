import type React from 'react'
import { useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { ItemStatusIcon } from '../glyphs'
import { openAsk, type OwnerKey } from '../model'
import { useHomeStore } from '../store'
import { DecisionCard } from './DecisionCard'
import { panelActions } from './panel-actions'
import { usePageItems } from './panel-parts'
import './panel.css'

/** The "等你决定" strip above a terminal's input or a chat composer: the page's open questions, one at a time.
 *  With `workerId`, only that Worker's question (the strip in an open Worker tab). */
export function DecisionDock({
  owner,
  workerId
}: {
  owner: OwnerKey
  workerId?: string
}): React.JSX.Element | null {
  const t = useTranslate()
  const pageItems = usePageItems(owner)
  const asks = pageItems.filter((i) => openAsk(i) && (!workerId || i.id === workerId))
  const key = workerId ? `worker:${workerId}` : owner
  const closed = useHomeStore((s) => s.closedDocks.includes(key))
  const [index, setIndex] = useState(0)
  if (asks.length === 0) {
    return null
  }
  if (closed) {
    return (
      <button
        type="button"
        data-hp="dock"
        data-closed="true"
        onClick={() => panelActions.toggleDock(key)}
      >
        <ItemStatusIcon status="decide" size={12} />
        <span>
          {t('passero.homePanel.dock.count', '{{count}} waiting on you', { count: asks.length })}
        </span>
        <span className="flex-1" />
        <ChevronUp size={13} />
      </button>
    )
  }
  const at = Math.min(index, asks.length - 1)
  return (
    <div data-hp="dock">
      <div data-hp="head">
        <ItemStatusIcon status="decide" size={12} />
        <span>{t('passero.homePanel.groups.decide', 'Needs you')}</span>
        {asks.length > 1 ? (
          <>
            <button
              type="button"
              data-hp="ibtn"
              aria-label={t('passero.homePanel.dock.previous', 'Previous')}
              onClick={() => setIndex(Math.max(0, at - 1))}
            >
              <ChevronLeft size={13} />
            </button>
            <span data-hp="dim">
              {at + 1}/{asks.length}
            </span>
            <button
              type="button"
              data-hp="ibtn"
              aria-label={t('passero.homePanel.dock.next', 'Next')}
              onClick={() => setIndex(Math.min(asks.length - 1, at + 1))}
            >
              <ChevronRight size={13} />
            </button>
          </>
        ) : null}
        <span className="flex-1" />
        <button
          type="button"
          data-hp="ibtn"
          aria-label={t('passero.homePanel.dock.fold', 'Fold')}
          onClick={() => panelActions.toggleDock(key)}
        >
          <ChevronDown size={13} />
        </button>
      </div>
      <DecisionCard item={asks[at]} compact />
    </div>
  )
}
