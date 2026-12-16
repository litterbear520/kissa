import { useMemo } from 'react'
import { useHomeStore } from './store'

type Group = { id: string; parentPath?: string | null }
type Folder = { projectGroupId: string }

/** Passero: the Home repo's group holds the Router's and each Lead's folder workspace; the sidebar shows those as
 *  the Router and Projects rows, so the 仓库 list leaves the group out. The Home repo itself stays a repo. */
export function useWithoutHomeFolders<G extends Group, F extends Folder>(
  folderWorkspaces: readonly F[],
  projectGroups: readonly G[]
): readonly [readonly F[], readonly G[]] {
  const homePath = useHomeStore((s) => s.homePath)
  return useMemo(() => {
    const home = homePath ? projectGroups.filter((g) => g.parentPath === homePath) : []
    if (home.length === 0) {
      return [folderWorkspaces, projectGroups] as const
    }
    const ids = new Set(home.map((g) => g.id))
    return [
      folderWorkspaces.filter((f) => !ids.has(f.projectGroupId)),
      projectGroups.filter((g) => !ids.has(g.id))
    ] as const
  }, [folderWorkspaces, projectGroups, homePath])
}
