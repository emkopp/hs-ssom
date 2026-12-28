// Browser tests that need no AWS (docs/specs/010-teach-and-weeks/research.md R13): the built site,
// with the real security headers, and course answers from made-up data. Run "npm run build"
// and then "npm run test:browser". The tests against a deployed site are in tests/e2e.
import { defineConfig, devices } from '@playwright/test';

const address = 'http://127.0.0.1:4173';

export default defineConfig({
  testDir: './tests/browser',
  testMatch: '*.spec.ts',
  // The tests share one server and its data, which each test starts afresh.
  workers: 1,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  preserveOutput: 'never',
  use: { baseURL: address },
  // Starts the server before the tests, waits until it answers, and stops it afterwards.
  webServer: {
    command: 'node tests/browser/server.ts',
    url: address,
    reuseExistingServer: false,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
