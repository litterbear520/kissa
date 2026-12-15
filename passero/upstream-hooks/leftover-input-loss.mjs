export const HOOKS = [
  {
    file: 'src/main/ipc/pty/spawn/spawn-commit-assembly.ts',
    contains: [
      '      runtime?.noteTerminalSpawnCommand?.(result.id, state.launchCommand ?? null)\n    }\n    await savePtySpawnPaneBinding('
    ],
    why: "The greeting's terminal command on a paired host sometimes ran twice. The spawn already carries the command, but main noted it only at publication, after the pane binding's disk save; the paired-create rescue (deliverPendingStartupCommandToBareRendererPty) ran during that save, saw no recorded command and wrote it again.",
    onConflict:
      "Keep upstream's version, then make sure the spawn's launch command is noted (noteTerminalSpawnCommand) before any await that follows the run being recorded as a fresh start (noteTerminalSpawnCommit)."
  },
  {
    file: 'src/renderer/src/lib/workspace/creation/worktree-creation-ready-toast.tsx',
    contains: ['    request.callerProvidesSurface === true\n  ) {'],
    why: "The greeting creates its workspace first and opens the chat, CLI or terminal itself once it exists (callerProvidesSurface), so upstream counted it as a create that opens nothing and showed a 'Worktree X is ready' toast that never went away when the user had switched away. Like a create that opens a chat, it skips that toast.",
    onConflict:
      "Keep upstream's version, then skip the ready toast when request.callerProvidesSurface is true, next to the check for a create that opens a native chat."
  }
]
