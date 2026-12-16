export const HOOKS = [
  {
    file: 'config/scripts/ci/unit-selection/check-test-file-runners.mjs',
    contains: [
      "name: 'Passero tests (passero-sync)'",
      "sources: ['.github/workflows/passero-sync.yml', 'passero/scripts/passero-tests.mjs']",
      "'node passero/scripts/passero-tests.mjs',"
    ],
    why: "The daily upstream sync runs Passero's tests through passero/scripts/passero-tests.mjs before it pushes main. This row makes the test file runners check in pnpm check:changed fail when the sync stops calling the script or the script stops collecting passero/**/*.test.mjs.",
    onConflict:
      "Keep upstream's version, then add the 'Passero tests (passero-sync)' row back as the first Passero entry of NON_UNIT_TEST_RUNNERS, before the 'Passero tests (passero-release)' row."
  },
  {
    file: 'tests/e2e/desktop/electron-fixtures/electron-launch-args.ts',
    contains: ["'-AppleLanguages',", "'(en)'"],
    why: "Golden E2E tests look for English text. On a Mac whose system language is not English, such as the user's Chinese Mac, the app under test followed the system and showed another language, so goldens failed. -AppleLanguages (en) makes macOS report English to that one launch. Windows reads the language from system settings, so a launch argument cannot change it there.",
    onConflict:
      "Keep upstream's version, then append '-AppleLanguages', '(en)' to the macOS return of getOrcaElectronLaunchArgs, after the AppKit -Apple... arguments that follow appPath."
  }
]
