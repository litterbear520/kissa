export const HOOKS = [
  {
    file: 'src/renderer/src/store/slices/editor/closing/close-file-action.ts',
    contains: [
      "import { passeroKeepsEmptyWorkspaces } from '@/passero/home/empty-workspace-policy'",
      '!passeroKeepsEmptyWorkspaces() &&'
    ],
    why: 'On desktop, closing the last file tab keeps the workspace selected so it shows the new chat page, like closing the last terminal, browser or chat tab.',
    onConflict:
      "Keep upstream's version, then put !passeroKeepsEmptyWorkspaces() first in shouldDeactivateWorktree."
  }
]
