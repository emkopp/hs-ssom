// The brand on a deployed site, signed out (docs/specs/003-site-branding/spec.md SC-002 to
// SC-005, kept by docs/specs/008-bright-flame-branding): accessibility, narrow screens, page
// weight, and nothing loaded from elsewhere.
import { expect, test, type Page } from '@playwright/test';
import { NARROW_SCREEN, scrollsSideways, seriousAccessibilityFaults } from './brand-checks.ts';

const HOME_HEADING = 'Come hungry. Leave on fire.';

const PAGES = [
  { name: 'home', path: '/', heading: HOME_HEADING },
  { name: 'not-found', path: '/no-such-page', heading: 'Page not found' },
];

const MAX_FIRST_VISIT_BYTES = 500_000;
const MAX_FIRST_TEXT_MS = 2_000;

/** Opens a page and waits until everything it asks for has arrived. */
async function open(page: Page, path: string, heading: string) {
  await page.goto(path, { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  await page.evaluate('document.fonts.ready.then(() => true)');
}

for (const { name, path, heading } of PAGES) {
  test(`the ${name} page has no serious accessibility fault`, async ({ page }) => {
    await open(page, path, heading);
    expect(await seriousAccessibilityFaults(page)).toEqual([]);
  });

  test(`the ${name} page does not scroll sideways on a narrow screen`, async ({ page }) => {
    await page.setViewportSize(NARROW_SCREEN);
    await open(page, path, heading);
    expect(await scrollsSideways(page)).toBe(false);
  });

  test(`the ${name} page loads only from the site, within its rules`, async ({ baseURL, page }) => {
    const requested: string[] = [];
    let blocked = 0;
    page.on('request', (request) => requested.push(new URL(request.url()).origin));
    // The browser reports anything the Content Security Policy refused to load.
    page.on('console', (message) => {
      if (message.text().includes('Content Security Policy')) blocked += 1;
    });

    await open(page, path, heading);

    // The site's address, and the one it forwards to, if they differ.
    const own = new Set([new URL(baseURL ?? '').origin, new URL(page.url()).origin]);
    expect(requested.length).toBeGreaterThan(0);
    expect(requested.filter((origin) => !own.has(origin)).length).toBe(0);
    expect(blocked).toBe(0);
  });
}

test('a first visit to the home page is light, and shows its text quickly', async ({ page }) => {
  // Each test gets a new browser profile, so nothing is cached yet.
  const sizes: Promise<number>[] = [];
  page.on('requestfinished', (request) => {
    sizes.push(request.sizes().then((size) => size.responseHeadersSize + size.responseBodySize));
  });

  await open(page, '/', HOME_HEADING);

  const bytes = (await Promise.all(sizes)).reduce((total, size) => total + size, 0);
  const firstText = await page.evaluate<number>(
    "performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? -1",
  );
  console.log(`first visit: ${bytes} bytes, first text after ${Math.round(firstText)} ms`);

  expect(bytes).toBeGreaterThan(0);
  expect(bytes).toBeLessThanOrEqual(MAX_FIRST_VISIT_BYTES);
  expect(firstText).toBeGreaterThan(0);
  expect(firstText).toBeLessThanOrEqual(MAX_FIRST_TEXT_MS);
});
