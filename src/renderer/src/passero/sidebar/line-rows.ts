import { useMemo } from 'react'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import { selectDrawnWorktreeCardStyle } from '@/store/appearance/worktree-card-style'

/** Whether the sidebar draws Passero's one-line workspace rows (Card style One line). */
export function useLineRows(): boolean {
  return useAppStoreFields(
    ['settings', 'worktreeCardsIntroChoice'],
    (s) => selectDrawnWorktreeCardStyle(s) === 'line'
  )
}

/** Line rows stack with no gap: under a repository header (6px trimmed) and between workspaces. */
export function useLineRowHeaderTrim(): number {
  return useLineRows() ? 6 : 0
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
