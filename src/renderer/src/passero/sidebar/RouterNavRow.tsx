import React from 'react'
import { RouterGlyph } from '@/passero/projects/glyphs'
import { goHome } from '@/passero/projects/navigation'
import { useHomeStore } from '@/passero/projects/store'
import { useTranslate } from '@/i18n/use-translate'
import { HomeRowTail } from './HomeRowTail'
import './passero-sidebar.css'

export function RouterNavRow(): React.JSX.Element {
  const t = useTranslate()
  const current = useHomeStore((s) => s.route?.kind === 'router')
  return (
    <button
      type="button"
      data-passero-router-row=""
      aria-current={current ? 'page' : undefined}
      onClick={() => goHome({ kind: 'router' })}
    >
      <RouterGlyph size={20} />
      <span className="min-w-0 flex-1 truncate">{t('passero.sidebar.router', 'Router')}</span>
      <HomeRowTail owner="router" />
    </button>
  )
}
