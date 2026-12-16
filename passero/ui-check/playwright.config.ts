// Loads in the runner and every worker before global setup seeds the e2e repo.
import './fixed-temp-names'
import '../../config/scripts/test-runtime/environment/inherited-git-env-setup'
import { defineConfig } from '@stablyai/playwright-test'

// The UI check drivers run on the e2e app fixtures; passero/ui-check/shoot.sh runs one driver per call.
export default defineConfig({
  testDir: './drivers',
  testMatch: '*.spec.ts',
  globalSetup: '../../tests/e2e/global-setup.ts',
  globalTeardown: '../../tests/e2e/global-teardown.ts',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: { trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [{ name: 'electron-headless', metadata: { orcaHeadful: false } }]
})
