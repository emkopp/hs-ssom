import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/coverage/**',
      '**/.terraform/**',
      'playwright-report/**',
      'test-results/**',
      'blob-report/**',
      // Spec Kit and agent tooling is not project code.
      '.specify/**',
      '.claude/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['apps/api/**/*.ts', 'scripts/**/*.ts', 'tests/**/*.ts', '*.config.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
  {
    // CloudFront Functions are plain scripts: CloudFront calls "handler" by name.
    files: ['infra/**/*.js'],
    languageOptions: { sourceType: 'script' },
    rules: {
      'no-var': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { varsIgnorePattern: '^handler$' }],
    },
  },
  {
    files: ['apps/web/src/**/*.{ts,tsx}', 'apps/web/tests/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
  },
  {
    // Reading pages never load what changes a course (docs/specs/010-teach-and-weeks, FR-002).
    files: ['apps/web/src/features/courses/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['**/teach/**'], message: 'Teach may use Courses, not the reverse.' },
          ],
        },
      ],
    },
  },
);
