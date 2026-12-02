// The parts of the end-to-end tests that can be checked without a deployed site: reading
// the test users, hiding their details in logs, and the settings that stop Playwright from
// recording them. This repository and its logs are public.
import { describe, expect, it, vi } from 'vitest';

interface TestUser {
  email: string;
  password: string;
}
interface TestUsersModule {
  readTestUsers(options: {
    readParameter: (name: string) => Promise<string | undefined>;
    hideInLogs: ((line: string) => void) | undefined;
  }): Promise<[TestUser, TestUser]>;
  siteUrl(value: string | undefined): string;
}

// A path in a variable lets the tests run, and fail one by one, before the module exists.
const modulePath = '../../tests/e2e/test-users.ts';
const load = async () => (await import(/* @vite-ignore */ modulePath)) as TestUsersModule;

const first = { email: 'first@example.com', password: 'first-Secret-100%' };
const second = { email: 'second@example.com', password: 'second-Secret-200' };

const store = (one: string | undefined, two: string | undefined) =>
  vi.fn(async (name: string) => (name.endsWith('/1') ? one : two));
const both = () => store(JSON.stringify(first), JSON.stringify(second));

/** The error message, or an empty string if nothing was thrown. */
const failure = async (promise: Promise<unknown>) =>
  promise.then(
    () => '',
    (error: unknown) => {
      const { message, cause } = error as Error;
      return `${message} ${String(cause ?? '')}`;
    },
  );

describe('reading the test users', () => {
  it('reads exactly the two dev entries', async () => {
    const { readTestUsers } = await load();
    const readParameter = both();
    await expect(readTestUsers({ readParameter, hideInLogs: undefined })).resolves.toEqual([
      first,
      second,
    ]);
    expect(readParameter.mock.calls.map(([name]) => name)).toEqual([
      '/hs-ssom/dev/test-users/1',
      '/hs-ssom/dev/test-users/2',
    ]);
  });

  it('tells GitHub to hide every address and password, escaping "%"', async () => {
    const { readTestUsers } = await load();
    const lines: string[] = [];
    await readTestUsers({ readParameter: both(), hideInLogs: (line) => lines.push(line) });
    expect(lines).toEqual([
      '::add-mask::first@example.com',
      '::add-mask::first-Secret-100%25',
      '::add-mask::second@example.com',
      '::add-mask::second-Secret-200',
    ]);
  });

  it('hides the first user even if the second cannot be read', async () => {
    const { readTestUsers } = await load();
    const lines: string[] = [];
    const readParameter = store(JSON.stringify(first), 'not-set');
    await failure(readTestUsers({ readParameter, hideInLogs: (line) => lines.push(line) }));
    expect(lines).toHaveLength(2);
  });

  it.each([
    ['still holds the placeholder', 'not-set'],
    ['is missing', undefined],
  ])('says a user is not set up when the entry %s', async (_name, value) => {
    const { readTestUsers } = await load();
    const readParameter = store(JSON.stringify(first), value);
    const message = await failure(readTestUsers({ readParameter, hideInLogs: undefined }));
    expect(message).toContain('Test user 2 is not set up');
    expect(message).toContain('docs/setup.md');
  });

  it.each([
    ['plain text', 'do-not-print-this'],
    ['broken JSON', '{"email":"first@example.com","password":"do-not-print-this"'],
    ['no password', JSON.stringify({ email: 'do-not-print-this@example.com' })],
    ['an empty password', JSON.stringify({ email: 'do-not-print-this@example.com', password: '' })],
    [
      'a line break',
      JSON.stringify({ email: 'a@example.com', password: 'do-not-print-this\nsecond-line' }),
    ],
    ['a list', '["do-not-print-this"]'],
    ['null', 'null'],
  ])('refuses an entry with %s, without printing it', async (_name, value) => {
    const { readTestUsers } = await load();
    const readParameter = store(value, JSON.stringify(second));
    const message = await failure(readTestUsers({ readParameter, hideInLogs: undefined }));
    expect(message).toContain('Test user 1');
    expect(message).not.toContain('do-not-print-this');
  });

  // With one account twice, the check that users see only their own notes would prove
  // nothing.
  it('refuses the same address for both users', async () => {
    const { readTestUsers } = await load();
    const readParameter = store(
      JSON.stringify(first),
      JSON.stringify({ ...second, email: ' FIRST@example.com ' }),
    );
    const message = await failure(readTestUsers({ readParameter, hideInLogs: undefined }));
    expect(message).toContain('two different');
    expect(message.toLowerCase()).not.toContain('first@example.com');
  });
});

describe('the address under test', () => {
  it.each([
    ['https://example.com', 'https://example.com'],
    ['https://example.com/', 'https://example.com'],
    ['http://localhost:5173', 'http://localhost:5173'],
  ])('accepts %s', async (value, expected) => {
    const { siteUrl } = await load();
    expect(siteUrl(value)).toBe(expected);
  });

  it.each([undefined, '', 'example.com', 'http://example.com', 'http://localhost.example.com'])(
    'refuses %s, so a password is never sent unprotected',
    async (value) => {
      const { siteUrl } = await load();
      expect(() => siteUrl(value)).toThrow('E2E_BASE_URL');
    },
  );
});

describe('playwright.config.ts', () => {
  const configPath = '../../playwright.config.ts';

  interface Config {
    testDir: string;
    reporter: unknown;
    retries: number;
    workers: number;
    preserveOutput: string;
    globalSetup: string;
    use: Record<string, unknown>;
    projects: { use?: Record<string, unknown> }[];
  }
  const loadConfig = async () =>
    ((await import(/* @vite-ignore */ configPath)) as { default: Config }).default;

  // Each of these would hold passwords or tokens.
  it('records no traces, videos, or screenshots, in any browser', async () => {
    const config = await loadConfig();
    expect(config.use).toMatchObject({ trace: 'off', video: 'off', screenshot: 'off' });
    for (const project of config.projects) {
      for (const option of ['trace', 'video', 'screenshot']) {
        expect(project.use?.[option] ?? 'off').toBe('off');
      }
    }
  });

  it('keeps no failure files or reports, and copies no page content into them', async () => {
    const config = await loadConfig();
    expect(config.preserveOutput).toBe('never');
    expect(config.reporter).toBe('list');
    expect(process.env.PLAYWRIGHT_NO_COPY_PROMPT).toBe('1');
  });

  it('runs the tests in tests/e2e once each, one at a time', async () => {
    const config = await loadConfig();
    expect(config).toMatchObject({ testDir: './tests/e2e', retries: 0, workers: 1 });
    expect(config.globalSetup).toBe('./tests/e2e/global-setup.ts');
  });
});
