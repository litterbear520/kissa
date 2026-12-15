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
  },
  {
    file: 'src/renderer/src/lib/workspace/creation/worktree-creation-flow-execute.ts',
    contains: [
      "import { notifyPasseroWorkspaceCreated } from '@/passero/home/created-workspaces'",
      'notifyPasseroWorkspaceCreated(creationId, worktree, creationHostId, false)',
      'notifyPasseroWorkspaceCreated(creationId, worktree, creationHostId, shouldActivateOnCompletion)'
    ],
    why: "Tells the new chat page that the workspace it asked for exists, with its id, host and whether the user is still looking at it, so the page's first message or command starts there. A workspace that another window owns reports too, with false: the page hands its message to that window. Cancelled and failed creations never reach either line.",
    onConflict:
      "Keep upstream's version, then call notifyPasseroWorkspaceCreated(creationId, worktree, creationHostId, false) after the owned-elsewhere branch's completeWorktreeCreation and before its return, and notifyPasseroWorkspaceCreated(creationId, worktree, creationHostId, <whether completion activates it>) after the success path's launch."
  },
  {
    file: 'src/shared/window-ownership/window-ownership-agent-launch.ts',
    contains: [
      "import type { PasseroNewChatLaunchPayload } from '../passero/new-chat-launch'",
      '  | PasseroNewChatLaunchPayload\n',
      "kind === 'passero-new-chat'"
    ],
    why: 'The new chat page in one window starts a chat or terminal in a workspace that another window owns, through the same cross-window launch channel Orca uses for created workspaces.',
    onConflict:
      "Keep upstream's version, then add PasseroNewChatLaunchPayload to the OwnershipAgentLaunchPayload union and 'passero-new-chat' to the kinds isOwnershipAgentLaunchRequest accepts."
  },
  {
    file: 'src/renderer/src/runtime/window-ownership/window-ownership-agent-launch-listener.ts',
    contains: [
      "import { startNewChatHere } from '@/passero/home/new-chat-launch'",
      "case 'passero-new-chat': {"
    ],
    why: 'The owner window runs a launch the new chat page sent from another window with the same code the page runs for its own workspaces.',
    onConflict:
      "Keep upstream's version, then add the passero-new-chat case to executeOwnerWindowAgentLaunch: return { ok: await startNewChatHere({ worktreeId, hostId }, start, activate) } with start and activate from the payload."
  }
]
