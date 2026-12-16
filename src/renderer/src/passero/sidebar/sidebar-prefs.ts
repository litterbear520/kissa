import { create } from 'zustand'

const TREE_KEY = 'passero.sidebar.projectTree'

export const PASSERO_SECTION_KEYS = {
  projects: 'passero-projects',
  recent: 'passero-recent'
} as const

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
