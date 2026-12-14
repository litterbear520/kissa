import { isWebClient } from '@/components/sidebar/workspace-card/controller/worktree-card-model'

/** Desktop shows the new chat page in an empty workspace instead of opening a terminal or chat
 *  there. Paired web clients keep the host's seeded surfaces, which their tab sync mirrors. */
export function passeroKeepsEmptyWorkspaces(): boolean {
  return !isWebClient()
}
