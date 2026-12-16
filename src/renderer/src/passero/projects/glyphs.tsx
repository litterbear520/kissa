import type React from 'react'
import { AgentWorkingSpinner } from '@/components/agent/status/AgentWorkingSpinner'
import type { GlyphIcon, ItemStatus, ProjectGlyph as Glyph } from './model'
import './projects.css'

// The prototype's own line icons (24px box, 1.6 stroke), so a Project's mark reads the same as there.
const GLYPH_PATHS: Record<GlyphIcon, React.ReactNode> = {
  wave: <path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 11v2" />,
  bird: <path d="M4 19c3-1 5-3 6-6l2-5a4 4 0 0 1 7 1l2 1-2 1v2a6 6 0 0 1-6 6H8z" />,
  rocket: (
    <>
      <path d="M5 15c-1 2-1 4-1 4s2 0 4-1M14 4c3 0 6 3 6 6-2 4-6 7-9 8l-5-5c1-3 4-7 8-9z" />
      <circle cx="14.5" cy="9.5" r="1.5" />
    </>
  ),
  star: <path d="m12 4 2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z" />,
  layers: (
    <>
      <path d="M12 3 2.5 8 12 13l9.5-5z" />
      <path d="m2.5 12.5 9.5 5 9.5-5M2.5 16.5l9.5 5 9.5-5" />
    </>
  ),
  feather: <path d="M20 4c-6 0-12 4-13 12l-3 4M7 16h7M10 12h6" />,
  coin: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M9.5 9.5h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4M12 7.5v1.5M12 15v1.5" />
    </>
  ),
  box: (
    <>
      <path d="M21 7.5 12 3 3 7.5v9L12 21l9-4.5z" />
      <path d="M3 7.5l9 4.5 9-4.5M12 12v9" />
    </>
  )
}

export const GLYPH_CHOICES: Glyph[] = [
  { icon: 'wave', color: '#4fb67a' },
  { icon: 'bird', color: '#3fb6a8' },
  { icon: 'rocket', color: '#d97757' },
  { icon: 'star', color: '#e8a945' },
  { icon: 'layers', color: '#8e75f0' },
  { icon: 'feather', color: '#4e8df5' },
  { icon: 'coin', color: '#d4a03b' },
  { icon: 'box', color: '#c05a7c' }
]

const GLYPH_SIZES = { sm: [18, 12], lg: [26, 15], xl: [34, 18] } as const

/** A Project's mark: its icon in its color on a faint square of the same color. */
export function ProjectGlyph({
  glyph,
  size = 'sm'
}: {
  glyph: Glyph
  size?: keyof typeof GLYPH_SIZES
}): React.JSX.Element {
  const [box, icon] = GLYPH_SIZES[size]
  return (
    <span
      data-hp-mark="project"
      data-size={size}
      style={{ width: box, height: box, color: glyph.color, backgroundColor: `${glyph.color}26` }}
    >
      <svg
        width={icon}
        height={icon}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {GLYPH_PATHS[glyph.icon]}
      </svg>
    </span>
  )
}

/** The Router's mark: three nodes fanning out from one, on the accent square. */
export function RouterGlyph({ size = 20 }: { size?: number }): React.JSX.Element {
  const icon = Math.round(size * 0.62)
  return (
    <span
      data-hp-mark="router"
      style={{ width: size, height: size, borderRadius: Math.round(size / 3.2) }}
    >
      <svg
        width={icon}
        height={icon}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="5" r="2" />
        <circle cx="5" cy="18" r="2" />
        <circle cx="19" cy="18" r="2" />
        <path d="M12 7v4M12 11l-5.5 5.2M12 11l5.5 5.2" />
      </svg>
    </span>
  )
}

/** An item's state: decide is a half-filled amber circle, review a ring with a dot, run the spinner, done a check. */
export function ItemStatusIcon({
  status,
  size = 14,
  className
}: {
  status: ItemStatus
  size?: number
  className?: string
}): React.JSX.Element {
  if (status === 'run') {
    return (
      <span className={className} data-hp-status="run">
        <AgentWorkingSpinner size={12} />
      </span>
    )
  }
  return (
    <span className={className} data-hp-status={status}>
      <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
        {status === 'decide' ? (
          <>
            <circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="M8 1.8a6.2 6.2 0 0 0 0 12.4z" fill="currentColor" />
          </>
        ) : status === 'review' ? (
          <>
            <circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <circle cx="8" cy="8" r="2.6" fill="currentColor" />
          </>
        ) : (
          <>
            <circle cx="8" cy="8" r="7" fill="currentColor" />
            <path
              d="M5 8.2l2 2 4-4.2"
              fill="none"
              stroke="var(--sidebar)"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
      </svg>
    </span>
  )
}
