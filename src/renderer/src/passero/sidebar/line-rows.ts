import { useMemo } from 'react'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import { selectDrawnWorktreeCardStyle } from '@/store/appearance/worktree-card-style'

export function useLineRows(): boolean {
  return useAppStoreFields(
    ['settings', 'worktreeCardsIntroChoice'],
    (s) => selectDrawnWorktreeCardStyle(s) === 'line'
  )
}

// Upstream's 6px gap under a repository header, plus 2px so headers sit on the design's 30px rows.
const LINE_ROW_HEADER_TRIM = 8

export function useLineRowHeaderTrim(): number {
  return useLineRows() ? LINE_ROW_HEADER_TRIM : 0
}

export function lineRowHeaderTrimIn(container: Element): number {
  return container.querySelector('[data-worktree-card-line]') ? LINE_ROW_HEADER_TRIM : 0
}

export function useLineRowGaps<P extends { frames: readonly { after: number }[] }>(
  projection: P,
  lineRows: boolean
): P {
  return useMemo(() => {
    if (!lineRows) {
      return projection
    }
    // The projection's other fields are lazy getters, so keep it as the prototype and replace only frames.
    const flat: P = Object.create(projection, {
      frames: { value: projection.frames.map((frame) => ({ ...frame, after: 0 })) }
    })
    return flat
  }, [projection, lineRows])
}
