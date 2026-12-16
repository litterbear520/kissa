export const HOOKS = [
  {
    file: 'config/scripts/ci/unit-selection/check-test-file-runners.mjs',
    contains: [
      "name: 'Passero UI check drivers (passero-ui-check)'",
      "include: ['passero/ui-check/drivers/*.spec.ts']",
      "sources: ['passero/ui-check/playwright.config.ts']",
      `mirrors: ["testDir: './drivers'", "testMatch: '*.spec.ts'"]`
    ],
    why: "The UI check workflow runs the screenshot drivers in passero/ui-check/drivers through passero/ui-check/playwright.config.ts. Without this runner row, the test file runners check in pnpm check:changed fails for every driver.",
    onConflict:
      "Keep upstream's version, then add the 'Passero UI check drivers (passero-ui-check)' row back as the last entry of NON_UNIT_TEST_RUNNERS. If the UI check config changes its testDir or testMatch, change the mirrors text to match it."
  }
]
