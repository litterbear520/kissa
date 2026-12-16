import { create } from 'zustand'

// Passero's own sidebar choices that upstream settings have no field for. Section folds live in the
// upstream collapsedGroups set (PASSERO_SECTION_KEYS), which is saved with the window state.
const TREE_KEY = 'passero.sidebar.projectTree'

export const PASSERO_SECTION_KEYS = {
  projects: 'passero-projects',
  recent: 'passero-recent'
} as const

/** The fold key of one Project's worker list in tree mode. */
export function projectTreeFoldKey(projectId: string): string {
  return `passero-project-tree:${projectId}`
}

function readTree(): boolean {
  try {
    return localStorage.getItem(TREE_KEY) === '1'
  } catch {
    return false
  }
}

export const useSidebarPrefs = create<{ projectTree: boolean }>()(() => ({
  projectTree: readTree()
}))

export function setProjectTree(projectTree: boolean): void {
  useSidebarPrefs.setState({ projectTree })
  try {
    localStorage.setItem(TREE_KEY, projectTree ? '1' : '0')
  } catch {}
}
