export const HOOKS = [
  {
    file: 'src/renderer/src/runtime/web-session-tabs-sync/initial-terminal/initial-terminal-seeder.ts',
    contains: [
      "import { passeroKeepsEmptyWorkspaces } from '@/passero/home/empty-workspace-policy'",
      'if (passeroKeepsEmptyWorkspaces()) {'
    ],
    why: "A paired web client, or a desktop showing a paired server's workspace, no longer asks the host for a terminal when it selects an empty workspace; the workspace shows the new chat page like a local one. The phone's session page has its own rule in mobile/ and opens a terminal only for a workspace the phone just created with Blank terminal, which is the user's choice, so it stays.",
    onConflict:
      "Keep upstream's version, then return false at the top of the seeder's decide when passeroKeepsEmptyWorkspaces() is true. If upstream moves the empty-workspace bootstrap, gate whatever creates the first terminal for an empty mirrored workspace."
  },
  {
    file: 'src/renderer/src/runtime/hosted-terminals/restoration/web-runtime-worktree-terminal-after-wake.ts',
    contains: [
      "import { passeroKeepsEmptyWorkspaces } from '@/passero/home/empty-workspace-policy'",
      '!opts?.unknownHostCountIsEmpty &&\n      passeroKeepsEmptyWorkspaces()'
    ],
    why: "Every activation of a paired server's workspace also calls this. Once the host has reported the workspace empty, it used to create a terminal; now an empty workspace with no startup command keeps the new chat page. Creates still pass unknownHostCountIsEmpty, so a workspace made with Blank terminal gets its terminal, and tabs left from before the host slept are still respawned.",
    onConflict:
      "Keep upstream's version, then return false in the no-agent branch, before the host-count lookup, when the worktree has no terminal tabs, opts.startup is unset, opts.unknownHostCountIsEmpty is not true and passeroKeepsEmptyWorkspaces() is true."
  }
]
