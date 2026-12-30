// The bar of a section: Admin's and Support's pages in one row below the header
// (docs/specs/023-account-and-navigation/contracts/screens.md "The Bar of a Section"). What
// only a real browser can show: sizes, places on the screen, and moving between the pages.
import type { Page } from '@playwright/test';
import { NARROW_SCREEN, scrollsSideways, seriousAccessibilityFaults } from '../e2e/brand-checks.ts';
import { expect, signInAs, test } from './site.ts';

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };
const SIZES = [NARROW_SCREEN, PHONE, DESKTOP];

const ADMIN = [
  { title: 'Approval requests', path: '/admin' },
  { title: 'People', path: '/admin/people' },
  { title: 'Classes', path: '/admin/classes' },
];
const SUPPORT = [
  { title: 'View as someone', path: '/support' },
  { title: 'Architecture', path: '/support/architecture' },
];

const ACCOUNT = [
  { title: 'Your account', path: '/account' },
  { title: 'Sign-in and devices', path: '/account/devices' },
];

const bar = (page: Page, name = 'Admin pages') => page.getByRole('navigation', { name });
const option = (page: Page, title: string, name?: string) =>
  bar(page, name)
    .getByRole('link')
    .filter({ has: page.locator('.option-title', { hasText: title }) });

/** Whether any block's words are wider or higher than the block. */
const cutOff = (page: Page) =>
  page.evaluate<boolean>(
    `[...document.querySelectorAll('.section-bar .option')].some(
      (one) => one.scrollWidth > one.clientWidth || one.scrollHeight > one.clientHeight)`,
  );

async function expectTheBar(
  page: Page,
  name: string,
  pages: { title: string }[],
  present: string,
  width: number,
) {
  await expect(bar(page, name).getByRole('link')).toHaveCount(pages.length);
  await expect(bar(page, name).locator('[aria-current="page"] .option-title')).toHaveText(present);
  for (const { title } of pages) {
    const block = option(page, title, name);
    await expect(block).toBeInViewport({ ratio: 1 });
    expect((await block.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    // The small lines are for wider windows.
    await expect(block.locator('small')).toBeVisible({ visible: width >= 600 });
  }
  expect(await cutOff(page)).toBe(false);
  expect(await scrollsSideways(page)).toBe(false);
}

const WAITING = {
  userId: '019a0000-0000-4000-8000-000000000006',
  name: 'Waiting Person',
  email: 'waiting@example.com',
  queuedAt: '2026-12-01T12:00:00.000Z',
  version: 1,
};

test('Admin’s three pages lead to each other at every width', async ({ page }) => {
  // The table of the test server cannot answer the query of the list.
  await page.route('**/api/admin/queue*', (route) =>
    route.fulfill({ json: { people: [WAITING], nextCursor: null } }),
  );
  await signInAs(page, 'administrator');
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await page.goto('/admin', { waitUntil: 'networkidle' });
    await expect(option(page, 'Approval requests')).toContainText('1 waiting');
    for (const from of ADMIN) {
      for (const to of ADMIN.filter((one) => one !== from)) {
        await option(page, from.title).click();
        await expect(page).toHaveURL(new RegExp(`${from.path}$`));
        await option(page, to.title).click();
        await expect(page).toHaveURL(new RegExp(`${to.path}$`));
        await expectTheBar(page, 'Admin pages', ADMIN, to.title, size.width);
      }
    }
  }
});

test('Support’s two pages lead to each other, and each person has their own bars', async ({
  page,
}) => {
  await signInAs(page, 'support');
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await page.goto('/support', { waitUntil: 'networkidle' });
    await expectTheBar(page, 'Support pages', SUPPORT, 'View as someone', size.width);
    await option(page, 'Architecture', 'Support pages').click();
    await expect(page).toHaveURL(/\/support\/architecture$/);
    await expectTheBar(page, 'Support pages', SUPPORT, 'Architecture', size.width);
    await option(page, 'View as someone', 'Support pages').click();
    await expect(page).toHaveURL(/\/support$/);
  }
});

test('the account’s two pages lead to each other at every width', async ({ page }) => {
  await signInAs(page, 'student');
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await page.goto('/account', { waitUntil: 'networkidle' });
    await expectTheBar(page, 'Account pages', ACCOUNT, 'Your account', size.width);
    await option(page, 'Sign-in and devices', 'Account pages').click();
    await expect(page).toHaveURL(/\/account\/devices$/);
    await expectTheBar(page, 'Account pages', ACCOUNT, 'Sign-in and devices', size.width);
    expect(await seriousAccessibilityFaults(page)).toEqual([]);
    await option(page, 'Your account', 'Account pages').click();
    await expect(page).toHaveURL(/\/account$/);
  }
});

test('one page alone has no bar, and nor has someone who is refused', async ({ page }) => {
  await signInAs(page, 'administrator');
  await page.goto('/support/architecture', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(bar(page, 'Support pages')).toHaveCount(0);
});

for (const who of ['guest', 'student', 'teacher', 'waiting'] as const) {
  test(`a ${who} is shown no bar`, async ({ page }) => {
    await signInAs(page, who);
    for (const path of ['/admin', '/support']) {
      await page.goto(path, { waitUntil: 'networkidle' });
      await expect(page.getByRole('heading', { level: 1 }), path).toBeVisible();
      await expect(page.locator('.section-bar'), path).toHaveCount(0);
    }
  });
}

test('a page with a bar has no accessibility faults, narrow or wide', async ({ page }) => {
  await signInAs(page, 'support');
  for (const size of [NARROW_SCREEN, DESKTOP]) {
    await page.setViewportSize(size);
    for (const path of ['/admin', '/support']) {
      await page.goto(path, { waitUntil: 'networkidle' });
      await expect(page.locator('.section-bar'), path).toBeVisible();
      expect(await seriousAccessibilityFaults(page), path).toEqual([]);
    }
  }
});

test('with text at 200% the bar cuts nothing off', async ({ page }) => {
  const browser = await page.context().newCDPSession(page);
  await browser.send('Page.setFontSizes', { fontSizes: { standard: 32 } });
  await signInAs(page, 'administrator');
  for (const size of SIZES) {
    await page.setViewportSize(size);
    for (const { path } of ADMIN) {
      const at = `${path} at ${size.width}`;
      await page.goto(path, { waitUntil: 'networkidle' });
      await expect(bar(page).getByRole('link'), at).toHaveCount(ADMIN.length);
      expect(await cutOff(page), at).toBe(false);
      for (const block of await bar(page).getByRole('link').all()) {
        const { x, width } = (await block.boundingBox())!;
        expect(x, at).toBeGreaterThanOrEqual(0);
        expect(x + width, at).toBeLessThanOrEqual(size.width);
      }
      // The form on Classes is wider than 320 px at this size, with a bar or without.
      if (path !== '/admin/classes') expect(await scrollsSideways(page), at).toBe(false);
    }
  }
});
