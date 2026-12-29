// The ways to the fast tracks in a real browser, under the site's real security rules
// (docs/specs/016-fast-tracks FR-015, FR-022, SC-007, SC-008).
import type { Page, Response } from '@playwright/test';
import { NARROW_SCREEN, scrollsSideways, seriousAccessibilityFaults } from '../e2e/brand-checks.ts';
import { expect, signInAs, test } from './site.ts';

/** The banner features the newest fast track, whichever that is. */
const banner = (page: Page) => page.locator('.fast-banner');

/** Watches the site's scripts, and says which of them hold the Didache's text. */
function watchForTheText(page: Page) {
  const scripts: Response[] = [];
  page.on('response', (response) => {
    if (new URL(response.url()).pathname.endsWith('.js')) scripts.push(response);
  });
  return async () => {
    const bodies = await Promise.all(scripts.map((response) => response.text()));
    return { read: bodies.length, holding: bodies.filter((body) => body.includes('two ways')) };
  };
}

test('a guest finds the Didache from the home page', async ({ page }) => {
  const theText = watchForTheText(page);
  await signInAs(page, 'guest');
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(banner(page).getByRole('link', { name: 'Open this fast track' })).toBeVisible();
  const quickLinks = page.getByRole('navigation', { name: 'Quick links' });
  await expect(quickLinks.getByRole('link').first()).toHaveText('Fast Tracks');
  expect(await seriousAccessibilityFaults(page)).toEqual([]);

  await quickLinks.getByRole('link', { name: 'Fast Tracks' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Fast Tracks' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'The Didache' })).toBeVisible();
  expect(await seriousAccessibilityFaults(page)).toEqual([]);

  // Neither page fetches any of the text.
  const before = await theText();
  expect(before.read).toBeGreaterThan(0);
  expect(before.holding).toHaveLength(0);

  await page.locator('.site-mark').click();
  await expect(banner(page)).toBeVisible();
  // While the Didache is the newest, the banner leads to it. After that, by way of the list.
  if (await banner(page).getByRole('heading', { name: 'The Didache' }).isVisible()) {
    await banner(page).getByRole('link', { name: 'Open this fast track' }).click();
  } else {
    await banner(page).getByRole('link', { name: 'All fast tracks' }).click();
    await page.getByRole('link', { name: 'The Didache' }).click();
  }
  await expect(page.getByRole('heading', { level: 2, name: 'There are two ways' })).toBeVisible();
  await expect.poll(async () => (await theText()).holding.length).toBeGreaterThan(0);
});

test('a visitor is offered no fast track', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.getByRole('button', { name: 'Sign in' }).first()).toBeEnabled();
  await expect(banner(page)).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Fast Tracks' })).toHaveCount(0);
});

test('an administrator’s home page and member pages fit a narrow screen', async ({ page }) => {
  await page.setViewportSize(NARROW_SCREEN);
  await signInAs(page, 'administrator');
  for (const path of [
    '/',
    '/fast-tracks',
    '/fast-tracks/didache',
    '/fast-tracks/irenaeus',
    '/courses',
    '/teach',
    '/account',
    '/admin',
    '/admin/people',
    '/admin/classes',
  ]) {
    await page.goto(path, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { level: 1 }), path).toBeVisible();
    expect(await scrollsSideways(page), path).toBe(false);
    // On a narrow screen the member's pages are in the header's menu.
    const menu = page.getByRole('banner').getByRole('button', { name: 'Menu' });
    await menu.click();
    await expect(
      page.getByRole('banner').getByRole('link', { name: 'Fast Tracks', exact: true }),
      path,
    ).toBeVisible();
    expect(await scrollsSideways(page), path).toBe(false);
    await menu.click();
  }
});
