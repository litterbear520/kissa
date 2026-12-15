import {
  arrangeActivityItems,
  mergeActivityOrder,
  moveStripActivity
} from '@/components/right-sidebar/activity-bar/activity-bar-arrangement'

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
