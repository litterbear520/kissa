import type { TabGroupLayoutNode } from '../../../../shared/workspace-layout/tab-groups/tab-types'

/** The workspace's root split, read as a main area above a bottom panel that holds `panelGroupId`. */
export type BottomDock = {
  main: TabGroupLayoutNode
  panel: TabGroupLayoutNode
  /** The main area's share of the height. */
  ratio: number
}

export function layoutGroupIds(node: TabGroupLayoutNode): string[] {
  return node.type === 'leaf'
    ? [node.groupId]
    : [...layoutGroupIds(node.first), ...layoutGroupIds(node.second)]
}

export function bottomDockOf(
  layout: TabGroupLayoutNode | undefined,
  panelGroupId: string | undefined
): BottomDock | null {
  if (
    !layout ||
    !panelGroupId ||
    layout.type !== 'split' ||
    layout.direction !== 'vertical' ||
    !layoutGroupIds(layout.second).includes(panelGroupId)
  ) {
    return null
  }
  return { main: layout.first, panel: layout.second, ratio: layout.ratio ?? 0.5 }
}
