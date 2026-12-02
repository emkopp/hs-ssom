// End-to-end tests: a real browser against a deployed site. Run with "npm run test:e2e"
// after setting E2E_BASE_URL and signing in to AWS (docs/setup.md).
//
// The tests type real passwords and the repository's logs are public, so nothing records
// the browser, here or on a developer's computer.
import { defineConfig, devices } from '@playwright/test';

// Stops Playwright from copying the page's content, which can include typed text, into its
// notes about a failure.
process.env.PLAYWRIGHT_NO_COPY_PROMPT = '1';

export default defineConfig({
  testDir: './tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  // The two test users are shared, so tests run one at a time.
  workers: 1,
  // No automatic second try: it could hide a real fault, and repeated sign-ins with a
  // wrong password make Cognito refuse the user for a while.
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  // Only the list on screen: no HTML report, and no files kept afterwards.
  reporter: 'list',
  preserveOutput: 'never',
  timeout: 120_000,
  // Generous, because the first request to an idle function is slow (a "cold start").
  expect: { timeout: 20_000 },
  use: {
    baseURL: process.env.E2E_BASE_URL,
    trace: 'off',
    video: 'off',
    screenshot: 'off',
    actionTimeout: 20_000,
    navigationTimeout: 30_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
