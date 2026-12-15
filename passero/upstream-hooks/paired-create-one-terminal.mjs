const CARRY_WHY =
  "Carries callerProvidesSurface from the greeting's create to the paired host. Without it the host opens an empty shell before the greeting's own chat or terminal, so the new workspace has two tabs."
const CARRY_ON_CONFLICT =
  "Keep upstream's version, then pass callerProvidesSurface along wherever setupOnly is passed on this hop, sent only when true."

export const HOOKS = [
  {
    file: 'src/renderer/src/hooks/composer-state/submission/quick-creation-request.ts',
    contains: [
      '  setupOnly?: boolean\n  callerProvidesSurface?: boolean',
      '...(input.callerProvidesSurface ? { callerProvidesSurface: true } : {})'
    ],
    why: CARRY_WHY,
    onConflict: CARRY_ON_CONFLICT
  },
  {
    file: 'src/renderer/src/hooks/composer-state/submission/quick-creation-execution.ts',
    contains: ['callerProvidesSurface: options?.callerProvidesSurface === true'],
    why: CARRY_WHY,
    onConflict: CARRY_ON_CONFLICT
  },
  {
    file: 'src/renderer/src/lib/workspace/creation/pending-worktree-creation.ts',
    contains: ['  setupOnly?: boolean\n  callerProvidesSurface?: boolean'],
    why: CARRY_WHY,
    onConflict: CARRY_ON_CONFLICT
  },
  {
    file: 'src/renderer/src/lib/workspace/creation/worktree-creation-hook-preparation.ts',
    contains: [
      "'setupOnly' | 'callerProvidesSurface' | 'ephemeralVmRecipe'",
      '...(request.callerProvidesSurface ? { callerProvidesSurface: true } : {})'
    ],
    why: CARRY_WHY,
    onConflict: CARRY_ON_CONFLICT
  },
  {
    file: 'src/renderer/src/store/slices/worktrees/create/worktree-create-payload.ts',
    contains: [
      '  setupOnly?: boolean\n  callerProvidesSurface?: boolean',
      '...(options?.callerProvidesSurface ? { callerProvidesSurface: true } : {})'
    ],
    why: `${CARRY_WHY} This is the desktop client's request to a paired server.`,
    onConflict: CARRY_ON_CONFLICT
  },
  {
    file: 'src/shared/worktree/create-types.ts',
    contains: ['callerProvidesSurface?: boolean'],
    why: CARRY_WHY,
    onConflict: CARRY_ON_CONFLICT
  },
  {
    file: 'src/renderer/src/web/preload-api/workspaces/web-worktrees-api.ts',
    contains: ['...(args.callerProvidesSurface ? { callerProvidesSurface: true } : {})'],
    why: `${CARRY_WHY} This is the paired web client's request.`,
    onConflict:
      "Keep upstream's version, then send callerProvidesSurface: true in the worktree.create params when args.callerProvidesSurface is set (this builder does not pass setupOnly)."
  },
  {
    file: 'src/shared/rpc-contract/workspaces/worktree-create-params.ts',
    contains: ['callerProvidesSurface: z.boolean().optional()'],
    why: "The host's worktree.create schema accepts the field. Older hosts strip it and seed a shell as before; the official phone app never sends it.",
    onConflict:
      "Keep upstream's version, then add the optional boolean callerProvidesSurface next to setupOnly."
  },
  {
    file: 'src/main/runtime/rpc/methods/workspaces/worktree-create-args.ts',
    contains: ['...(params.callerProvidesSurface === true ? { promisedAgentChat: true } : {})'],
    why: "The host treats callerProvidesSurface like its own promised chat: the foreground provision, the background seed and folder creates all skip the empty shell for it. Setup and the user's startup command still open. caller-provides-surface.test.ts proves the round trip.",
    onConflict:
      "Keep upstream's version, then map params.callerProvidesSurface === true to whatever the host uses to know the caller provides the first surface (today promisedAgentChat)."
  },
  {
    file: 'src/renderer/src/lib/workspace/creation/worktree-creation-background-mount.ts',
    contains: [
      'request.agent !== null || setupIsOnlySurface || request.callerProvidesSurface === true',
      '!(request.callerProvidesSurface === true && !hasExplicitTerminalWork)'
    ],
    why: "When the user switches away while the greeting's workspace is being created, the client mounts it in the background and used to ask the paired host for an empty terminal of its own; the greeting then opened the chosen tab as a second one. Setup, default tabs, issue commands and startup still get their terminals.",
    onConflict:
      "Keep upstream's version, then treat request.callerProvidesSurface === true as callerProvidesSurface for the initial-terminal seed, and skip ensureWebRuntimeWorktreeTerminalAfterWake when it is set and the create has no explicit terminal work."
  }
]
