export const HOOKS = [
  {
    file: 'config/scripts/ci/unit-selection/check-test-file-runners.mjs',
    contains: [
      "name: 'Passero node tests (passero-sync)'",
      "include: ['passero/**/*.test.mjs']",
      "sources: ['.github/workflows/passero-sync.yml']",
      `mirrors: ["node --test 'passero/**/*.test.mjs'"]`
    ],
    why: "Passero's own node tests run only in the daily upstream sync. Without this runner row, the test file runners check in pnpm check:changed fails on main for every passero/**/*.test.mjs.",
    onConflict:
      "Keep upstream's version, then add the 'Passero node tests (passero-sync)' row back as the last entry of NON_UNIT_TEST_RUNNERS. If passero-sync.yml changes its node --test command, change the mirrors text to match it."
  }
]
