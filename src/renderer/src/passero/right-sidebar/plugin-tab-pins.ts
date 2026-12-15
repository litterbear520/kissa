const SEEN_PLUGIN_TABS_KEY = 'passero.rightSidebar.seenPluginTabs'

export type PluginTabPins = { seen: string[]; hidden: string[] }

// Pinned = not in activityBarHidden. Unseen plugin tabs start unpinned; seen ones keep the user's choice.
export function reconcilePluginTabPins({
  pluginIds,
  seen,
  hidden
}: {
  pluginIds: readonly string[]
  seen: readonly string[]
  hidden: readonly string[]
}): PluginTabPins | null {
  const unseen = pluginIds.filter((id) => !seen.includes(id))
  if (unseen.length === 0) {
    return null
  }
  return {
    seen: [...seen, ...unseen],
    hidden: [...hidden, ...unseen.filter((id) => !hidden.includes(id))]
  }
}

export function readSeenPluginTabs(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(SEEN_PLUGIN_TABS_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : []
  } catch {
    return []
  }
}

export function writeSeenPluginTabs(seen: readonly string[]): void {
  try {
    localStorage.setItem(SEEN_PLUGIN_TABS_KEY, JSON.stringify(seen))
  } catch {
    // Unsaved, the tabs count as new again next launch and start unpinned.
  }
}
