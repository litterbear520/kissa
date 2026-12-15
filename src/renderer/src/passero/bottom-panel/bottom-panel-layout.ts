import type { TabGroupLayoutNode } from '../../../../shared/workspace-layout/tab-groups/tab-types'

/** The workspace's tree read as a main area above a bottom panel made of the panel's groups. */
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
  panelGroupIds: readonly string[] | undefined
): BottomDock | null {
  if (!layout || !panelGroupIds?.length) {
    return null
  }
  const inPanel = (id: string): boolean => panelGroupIds.includes(id)
  if (layoutGroupIds(layout).every(inPanel)) {
    return { main: null, panel: layout, ratio: null }
  }
  if (
    layout.type !== 'split' ||
    layout.direction !== 'vertical' ||
    !layoutGroupIds(layout.second).some(inPanel)
  ) {
    return null
  }
  return { main: layout.first, panel: layout.second, ratio: layout.ratio ?? 0.5 }
}
