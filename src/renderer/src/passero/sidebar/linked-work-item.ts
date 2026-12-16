import { projectIdOf, type ItemStatus, type Project, type WorkItem } from '@/passero/projects/model'
import { useHomeStore } from '@/passero/projects/store'

export type LinkedWorkItem = { status: ItemStatus; project: Project | null }

/** The work item running in this pane; inside a split, the one whose own pane it is. */
export function useLinkedWorkItem(tabId: string, paneKey: string): LinkedWorkItem | null {
  const item = useHomeStore((s) => {
    let inTab: WorkItem | null = null
    for (const id in s.items) {
      const session = s.items[id]?.session
      if (session?.tabId !== tabId) {
        continue
      }
      if (session.paneKey === paneKey) {
        return s.items[id]
      }
      if (!session.paneKey && !inTab) {
        inTab = s.items[id]
      }
    }
    return inTab
  })
  const projectId = item ? projectIdOf(item.owner) : null
  const project = useHomeStore((s) =>
    projectId ? (s.projects.find((p) => p.id === projectId) ?? null) : null
  )
  return item ? { status: item.status, project } : null
}
