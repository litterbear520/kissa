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
  },
  {
    file: 'tests/e2e/desktop/electron-fixtures/electron-launch-args.ts',
    contains: ["'-AppleLanguages',", "'(en)'"],
    why: "Golden E2E tests look for English text. On a Mac whose system language is not English, such as the user's Chinese Mac, the app under test followed the system and showed another language, so goldens failed. -AppleLanguages (en) makes macOS report English to that one launch. Windows reads the language from system settings, so a launch argument cannot change it there.",
    onConflict:
      "Keep upstream's version, then append '-AppleLanguages', '(en)' to the macOS return of getOrcaElectronLaunchArgs, after the AppKit -Apple... arguments that follow appPath."
  }
]
