import { defineConfig } from 'vitest/config';

// One config, several "projects": named groups of tests that can run separately.
// `npm test` runs unit, web, and contract. `npm run test:integration` needs DynamoDB Local.
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          environment: 'node',
          include: ['apps/api/tests/unit/**/*.test.ts', 'scripts/tests/**/*.test.ts'],
        },
      },
      {
        test: {
          name: 'web',
          // jsdom simulates a browser page inside Node.
          environment: 'jsdom',
          include: ['apps/web/tests/**/*.test.{ts,tsx}'],
          // Without this, style files read as empty, and the style checks would see nothing.
          css: { include: /.+/ },
        },
      },
      {
        test: {
          name: 'contract',
          environment: 'node',
          include: ['apps/api/tests/contract/**/*.test.ts'],
        },
      },
      {
        test: {
          name: 'integration',
          environment: 'node',
          include: ['apps/api/tests/integration/**/*.test.ts'],
          // Tests share one local database, so run files one at a time.
          fileParallelism: false,
        },
      },
    ],
  },
});
