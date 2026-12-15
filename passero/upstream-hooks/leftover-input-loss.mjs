export const HOOKS = [
  {
    file: 'src/main/ipc/pty/spawn/spawn-commit-assembly.ts',
    contains: [
      '      runtime?.noteTerminalSpawnCommand?.(result.id, state.launchCommand ?? null)\n    }\n    await savePtySpawnPaneBinding('
    ],
    why: "The greeting's terminal command on a paired host sometimes ran twice. The spawn already carries the command, but main noted it only at publication, after the pane binding's disk save; the paired-create rescue (deliverPendingStartupCommandToBareRendererPty) ran during that save, saw no recorded command and wrote it again.",
    onConflict:
      "Keep upstream's version, then make sure the spawn's launch command is noted (noteTerminalSpawnCommand) before any await that follows the run being recorded as a fresh start (noteTerminalSpawnCommit)."
  }
]
