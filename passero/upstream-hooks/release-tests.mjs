export const HOOKS = [
  {
    file: 'config/scripts/ci/unit-selection/check-test-file-runners.mjs',
    contains: [
      "name: 'Passero tests (passero-release)'",
      "sources: ['.github/workflows/passero-release.yml', 'passero/scripts/passero-tests.mjs']",
      "'node passero/scripts/passero-tests.mjs',",
      `"const NODE_TESTS = 'passero/**/*.test.mjs'"`
    ],
    why: "The release runs Passero's node tests through passero/scripts/passero-tests.mjs before it builds. This row makes the test file runners check in pnpm check:changed fail when the release workflow stops calling the script or the script stops collecting passero/**/*.test.mjs.",
    onConflict:
      "Keep upstream's version, then add the 'Passero tests (passero-release)' row back after the 'Passero tests (passero-sync)' row, before the 'Passero UI check drivers (passero-ui-check)' row."
  }
]
