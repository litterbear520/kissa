import { projectIdOf, type ItemStatus, type Project } from '@/passero/projects/model'
import { useHomeStore } from '@/passero/projects/store'

export type LinkedWorkItem = { status: ItemStatus; project: Project | null }

/** The Router or Project Worker that runs in this tab, if any: its status and its Project. */
export function useLinkedWorkItem(tabId: string): LinkedWorkItem | null {
  const item = useHomeStore((s) => {
    for (const id in s.items) {
      if (s.items[id]?.session?.tabId === tabId) {
        return s.items[id]
      }
    }
    return null
  })
  const projectId = item ? projectIdOf(item.owner) : null
  const project = useHomeStore((s) =>
    projectId ? (s.projects.find((p) => p.id === projectId) ?? null) : null
  )
  return item ? { status: item.status, project } : null
}
