import type React from 'react'
import { AudioWaveform, Bird, Box, Coins, Feather, Layers, Rocket, Star } from 'lucide-react'
import { AgentWorkingSpinner } from '@/components/agent/status/AgentWorkingSpinner'
import { cn } from '@/lib/class-names'
import type { GlyphIcon, ItemStatus, ProjectGlyph as Glyph } from './model'
import './projects.css'

const GLYPH_ICONS: Record<
  GlyphIcon,
  React.ComponentType<{ size?: number; strokeWidth?: number }>
> = {
  wave: AudioWaveform,
  bird: Bird,
  rocket: Rocket,
  star: Star,
  layers: Layers,
  feather: Feather,
  coin: Coins,
  box: Box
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
  const Icon = GLYPH_ICONS[glyph.icon]
  const [box, icon] = GLYPH_SIZES[size]
  return (
    <span
      className="passero-pglyph"
      data-size={size}
      style={{ width: box, height: box, color: glyph.color, backgroundColor: `${glyph.color}26` }}
    >
      <Icon size={icon} strokeWidth={1.6} />
    </span>
  )
}

/** The Router's mark: three nodes fanning out from one, on the accent square. */
export function RouterGlyph({ size = 20 }: { size?: number }): React.JSX.Element {
  const icon = Math.round(size * 0.62)
  return (
    <span
      className="passero-rglyph"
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
      <span className={cn('passero-si', className)} data-status="run">
        <AgentWorkingSpinner size={12} />
      </span>
    )
  }
  return (
    <span className={cn('passero-si', className)} data-status={status}>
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
