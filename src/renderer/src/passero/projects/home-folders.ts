import { useMemo } from 'react'
import { useHomeStore } from './store'
import type { Project, RouterConfig } from './model'

type Group = { id: string; parentGroupId?: string | null }
type Folder = { id: string; projectGroupId: string }
type Repo = { projectGroupId?: string | null }

const FOLDER_PREFIX = 'folder:'

/** Folder workspace ids the Home record runs a Lead in: the Router and every Project, archived too. */
export function homeFolderIds(
  router: Pick<RouterConfig, 'session'> | null,
  projects: readonly Pick<Project, 'leadSession'>[]
): ReadonlySet<string> {
  const ids = new Set<string>()
  for (const session of [router?.session, ...projects.map((p) => p.leadSession)]) {
    if (session?.worktreeId.startsWith(FOLDER_PREFIX)) {
      ids.add(session.worktreeId.slice(FOLDER_PREFIX.length))
    }
  }
  return ids
}

/** Hides Home's own folder workspaces, and a group only once nothing else is left in it. */
export function withoutHomeFolders<G extends Group, F extends Folder>(
  folderWorkspaces: readonly F[],
  projectGroups: readonly G[],
  repos: readonly Repo[],
  homeIds: ReadonlySet<string>
): readonly [readonly F[], readonly G[]] {
  if (homeIds.size === 0) {
    return [folderWorkspaces, projectGroups] as const
  }
  const folders = folderWorkspaces.filter((f) => !homeIds.has(f.id))
  const emptied = new Set(
    folderWorkspaces.filter((f) => homeIds.has(f.id)).map((f) => f.projectGroupId)
  )
  for (const id of [
    ...folders.map((f) => f.projectGroupId),
    ...repos.map((r) => r.projectGroupId),
    ...projectGroups.map((g) => g.parentGroupId)
  ]) {
    if (id) {
      emptied.delete(id)
    }
  }
  return [folders, projectGroups.filter((g) => !emptied.has(g.id))] as const
}

export function useWithoutHomeFolders<G extends Group, F extends Folder>(
  folderWorkspaces: readonly F[],
  projectGroups: readonly G[],
  repos: readonly Repo[]
): readonly [readonly F[], readonly G[]] {
  const router = useHomeStore((s) => s.router)
  const projects = useHomeStore((s) => s.projects)
  const homeIds = useMemo(() => homeFolderIds(router, projects), [router, projects])
  return useMemo(
    () => withoutHomeFolders(folderWorkspaces, projectGroups, repos, homeIds),
    [folderWorkspaces, projectGroups, repos, homeIds]
  )
}
