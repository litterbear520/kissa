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
  },
  {
    file: 'src/renderer/src/lib/agent-session/launch/new-tab/launch-agent-in-new-tab-args.ts',
    contains: ['  selectWorktree?: false'],
    why: "The New chat page starts a CLI on a paired host without selecting its workspace, and opens the workspace once the host takes the first message, so a refusal leaves the page and what was typed. Upstream's web launch already takes selectWorktree; this lets a caller pass it.",
    onConflict:
      "Keep upstream's version, then let LaunchAgentInNewTabArgs carry an optional selectWorktree: false."
  },
  {
    file: 'src/renderer/src/lib/agent-session/launch/new-tab/launch-agent-in-new-tab.ts',
    contains: ['...(args.selectWorktree === false ? { selectWorktree: false } : {}),'],
    why: 'Passes selectWorktree: false on to launchAgentInWebHostTab, which focuses the new tab in its workspace without selecting the workspace.',
    onConflict:
      "Keep upstream's version, then pass args.selectWorktree === false through to the paired host's web launch."
  },
  {
    file: 'src/renderer/src/components/agent/AgentLaunchPromptComposer.tsx',
    contains: [
      '  refusalToldByCaller?: boolean',
      'launchRefused.current = refusalToldByCaller === true && !launched',
      'reportComposerError(refused && text !== null ? null : text, detail)'
    ],
    why: "The greeting's launch refusals already show the host's reason in a toast and keep the text in the box; the composer then added its generic \"Can't send right now, wait for the current action to finish\" although nothing was running. With refusalToldByCaller (only the greeting passes it) the composer adds nothing after a refused launch; every other caller is unchanged.",
    onConflict:
      "Keep upstream's version, then add the optional refusalToldByCaller prop: when the launch it sends returns false, the next composer error report is replaced by a clear."
  }
]
