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
  },
  {
    file: 'src/renderer/src/components/sidebar/worktree-list/rows/SectionHeader.tsx',
    contains: [
      "import { ProjectRowMenuScope } from '@/passero/sidebar/ProjectRowMenu'",
      '<ProjectRowMenuScope',
      '</ProjectRowMenuScope>'
    ],
    absent: ['RepoHeaderMenuScope'],
    why: "Right-click, the menu key and Shift+F10 on a project row open the same menu as its ⋯, with Passero's New chat, New workspace… and Reveal in Finder on top.",
    onConflict:
      "Keep upstream's version, then wrap the header row in ProjectRowMenuScope where upstream wraps it in RepoHeaderMenuScope. Pass menu={null} for rows that are not repo rows and the repo, hostRepos, label, projectGroups, actions, pinHost and hostLocalized of the row otherwise. If upstream adds props to RepoHeaderMenuScope, add them to ProjectRowMenuProps."
  }
]
