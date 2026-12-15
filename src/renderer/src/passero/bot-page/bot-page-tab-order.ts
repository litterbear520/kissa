import {
  arrangeActivityItems,
  mergeActivityOrder,
  moveStripActivity
} from '@/components/right-sidebar/activity-bar/activity-bar-arrangement'
import { isBotPageTab } from './bot-page-route'

export function arrangeBotPageTabs(shownIds: readonly string[], saved: string[]): string[] {
  return arrangeActivityItems(
    shownIds.map((id) => ({ id })),
    saved
  ).map((item) => item.id)
}

export function moveBotPageTab(
  saved: string[],
  shownIds: readonly string[],
  fromId: string,
  toId: string
): string[] | null {
  const moved = moveStripActivity(shownIds, new Set(shownIds), fromId, toId)
  return moved ? mergeActivityOrder(saved, moved) : null
}

/** The row's reset: its own tabs go back to the default order; plugin tabs keep theirs. */
export function resetBotPageTabs(saved: string[]): string[] {
  return saved.filter((id) => !isBotPageTab(id))
}
