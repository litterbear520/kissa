export const HOOKS = [
  {
    file: 'config/scripts/typecheck/project-execution/run-typecheck-projects-in-parallel.mjs',
    contains: ["{ config: 'passero/ui-check/tsconfig.json', heapGib: 2 }"],
    why: "The UI check drivers in passero/ui-check are typechecked as their own project. This row makes pnpm typecheck run it and lets check:changed pass it as --project; without it the drivers' types are never checked.",
    onConflict:
      "Keep upstream's version, then add { config: 'passero/ui-check/tsconfig.json', heapGib: 2 } back as the last entry of TYPECHECK_PROJECTS."
  },
  {
    file: 'config/scripts/preflight/changed-checks/check-changed-selection.mjs',
    contains: [
      "{ config: 'passero/ui-check/tsconfig.json', inputs: ['passero/ui-check/', 'tests/e2e/', 'src/'] }"
    ],
    why: 'pnpm check:changed typechecks the UI check drivers when they change, or when the e2e helpers or app types they import change.',
    onConflict:
      "Keep upstream's version, then add the passero/ui-check/tsconfig.json row back as the last entry of TYPECHECK_INPUTS."
  }
]
