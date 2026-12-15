import type { TabGroupLayoutNode } from '../../../../shared/workspace-layout/tab-groups/tab-types'

/** The workspace's tree read as a main area above a bottom panel that holds the panel's group. */
export type BottomDock = {
  /** Null while the panel is the whole layout, before main gives the main area back. */
  main: TabGroupLayoutNode | null
  panel: TabGroupLayoutNode
  /** The main area's share of the height, when the layout holds one. */
  ratio: number | null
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
  if (!layout || !panelGroupId) {
    return null
  }
  if (layout.type === 'leaf') {
    return layout.groupId === panelGroupId ? { main: null, panel: layout, ratio: null } : null
  }
  if (layout.direction !== 'vertical' || !layoutGroupIds(layout.second).includes(panelGroupId)) {
    return null
  }
  return { main: layout.first, panel: layout.second, ratio: layout.ratio ?? 0.5 }
}
