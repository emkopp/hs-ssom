// The header that stays, its menu, and the footer (docs/specs/022-header-and-footer,
// docs/design/header-and-footer.md). What only a real browser can show: sizes, places on the
// screen, and the keyboard.
import type { Locator, Page } from '@playwright/test';
import { NARROW_SCREEN, scrollsSideways, seriousAccessibilityFaults } from '../e2e/brand-checks.ts';
import { CLASS, WEEK_ONE, YEAR } from './data.ts';
import { expect, signInAs, startText, test } from './site.ts';

const PHONE = { width: 390, height: 844 };
const ON_ITS_SIDE = { width: 844, height: 390 };
const DESKTOP = { width: 1280, height: 800 };

const header = (page: Page) => page.locator('.site-header');
const menu = (page: Page) => header(page).getByRole('button', { name: 'Menu' });
const list = (page: Page) => header(page).locator('.site-menu-list');
const links = (page: Page) => list(page).getByRole('link');
const signOut = (page: Page) => list(page).getByRole('button', { name: 'Sign out' });

const rect = async (target: Locator) => (await target.boundingBox())!;
const headerBottom = async (page: Page) => {
  const { y, height } = await rect(header(page));
  return y + height;
};
const scrolled = (page: Page) => page.evaluate<number>('window.scrollY');
const toTheEnd = (page: Page) => page.evaluate('window.scrollTo(0, document.body.scrollHeight)');

async function openPrivacy(page: Page, size = PHONE) {
  await page.setViewportSize(size);
  await signInAs(page, 'student');
  await page.goto('/privacy', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible();
}

test('"Menu" opens and closes without moving a scrolled page', async ({ page }) => {
  await openPrivacy(page);
  await page.evaluate('window.scrollTo(0, 500)');
  const before = await scrolled(page);
  expect(before).toBeGreaterThan(0);

  await menu(page).click();
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(links(page).first()).toBeVisible();
  expect(await scrolled(page)).toBe(before);

  await menu(page).click();
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(links(page)).toHaveCount(0);
  await expect(menu(page)).toBeFocused();
  expect(await scrolled(page)).toBe(before);
});

test('the menu closes with Escape, and by the keyboard passing its ends', async ({ page }) => {
  await openPrivacy(page);
  await menu(page).press('Enter');
  await page.keyboard.press('Tab');
  await expect(links(page).first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(links(page)).toHaveCount(0);
  await expect(menu(page)).toBeFocused();

  // On past "Sign out".
  await menu(page).press('Enter');
  await signOut(page).focus();
  await page.keyboard.press('Tab');
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');

  // Back past "Menu".
  await menu(page).press('Enter');
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Shift+Tab');
  await expect(header(page).locator('.site-mark')).toBeFocused();
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');
});

test('a press outside closes the menu and does what was pressed', async ({ page }) => {
  await openPrivacy(page);
  await menu(page).click();
  // Beside the list, where the page shows.
  await page.mouse.click(5, PHONE.height - 5);
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');

  await menu(page).click();
  await header(page).locator('.site-mark').click();
  await expect(page).toHaveURL(/\/$/);
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');
});

test('choosing a link, Back, and Forward close the menu', async ({ page }) => {
  await openPrivacy(page);
  await menu(page).click();
  await links(page).filter({ hasText: 'Account' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Your account' })).toBeVisible();
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');

  // The present page: nothing loads, and the focus goes to "Menu".
  await menu(page).click();
  await links(page).filter({ hasText: 'Account' }).click();
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(menu(page)).toBeFocused();

  await menu(page).click();
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible();
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');
  await menu(page).click();
  await page.goForward();
  await expect(page.getByRole('heading', { level: 1, name: 'Your account' })).toBeVisible();
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');
});

test('a wider window has the row in place of the open menu', async ({ page }) => {
  await openPrivacy(page);
  await menu(page).click();
  await page.setViewportSize(DESKTOP);
  await expect(menu(page)).toHaveCount(0);
  await expect(links(page)).toHaveText(['Fast Tracks', 'Courses', 'Account']);
  // The style file answers at once. Narrowing again before the page has heard of the wide
  // window would leave the menu rightly open.
  await expect(page.getByRole('navigation', { name: 'Your pages' })).toHaveAttribute(
    'data-open',
    'false',
  );
  await page.setViewportSize(PHONE);
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');
});

const MENUS = {
  guest: ['Home', 'Fast Tracks', 'Account'],
  student: ['Home', 'Fast Tracks', 'Courses', 'Account'],
  teacher: ['Home', 'Fast Tracks', 'Courses', 'Teach', 'Account'],
  administrator: ['Home', 'Fast Tracks', 'Courses', 'Teach', 'Account', 'Admin', 'Support'],
  support: ['Home', 'Fast Tracks', 'Courses', 'Account', 'Admin', 'Support'],
  waiting: ['Home', 'Account'],
} as const;

for (const [who, names] of Object.entries(MENUS)) {
  test(`the ${who}’s header has their pages, in the menu and in the row`, async ({ page }) => {
    await signInAs(page, who as keyof typeof MENUS);
    for (const size of [NARROW_SCREEN, ON_ITS_SIDE, PHONE]) {
      await page.setViewportSize(size);
      await page.goto('/privacy', { waitUntil: 'networkidle' });
      await menu(page).click();
      await expect(links(page)).toHaveText([...names]);
      // Every link can be reached, and "Sign out" is seen at once.
      await expect(signOut(page)).toBeInViewport({ ratio: 1 });
      for (const link of await links(page).all()) {
        await link.scrollIntoViewIfNeeded();
        await expect(link).toBeInViewport({ ratio: 0.99 });
        expect((await rect(link)).height).toBeGreaterThanOrEqual(44);
      }
      expect(await scrollsSideways(page)).toBe(false);
      expect(await seriousAccessibilityFaults(page)).toEqual([]);
    }

    for (const width of [1024, DESKTOP.width]) {
      await page.setViewportSize({ width, height: DESKTOP.height });
      // In the row, the school's name leads home.
      await expect(links(page)).toHaveText(names.slice(1));
      await expect(signOut(page)).toBeVisible();
      // One row: nothing has wrapped under anything else.
      expect((await rect(header(page))).height).toBe(64);
      expect(await scrollsSideways(page)).toBe(false);
    }
  });
}

test('the present page is marked, and Home only on the home page', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await signInAs(page, 'student');
  await page.goto(`/courses/${CLASS}/${YEAR}/weeks/${WEEK_ONE}`);
  await menu(page).click();
  await expect(list(page).locator('[aria-current="page"]')).toHaveText(['Courses']);
  await page.goto('/');
  await menu(page).click();
  await expect(list(page).locator('[aria-current="page"]')).toHaveText(['Home']);
});

test('the header stays at the top, and the footer is one row', async ({ page }) => {
  await signInAs(page, 'student');
  const paths = [
    '/',
    '/account',
    '/privacy',
    '/no-such-page',
    `/courses/${CLASS}/${YEAR}/weeks/${WEEK_ONE}`,
    '/fast-tracks/didache',
    '/fast-tracks/irenaeus',
  ];
  for (const size of [NARROW_SCREEN, PHONE, ON_ITS_SIDE, DESKTOP]) {
    await page.setViewportSize(size);
    for (const path of paths) {
      const at = `${path} at ${size.width}`;
      await page.goto(path, { waitUntil: 'networkidle' });
      await expect(page.getByRole('heading', { level: 1 }), at).toBeVisible();
      await toTheEnd(page);
      await expect.poll(async () => (await rect(header(page))).y, at).toBe(0);
      expect((await rect(header(page))).height, at).toBe(size.width < 1024 ? 56 : 64);
      const footer = page.getByRole('contentinfo');
      await expect(footer.getByRole('link'), at).toHaveText(['Privacy']);
      expect((await rect(footer)).height, at).toBeLessThan(60);
      const words = footer.locator('p');
      expect((await rect(words)).height, at).toBeLessThan(30);
      expect(await scrollsSideways(page), at).toBe(false);
    }
  }
});

test('a visitor is offered "Sign in", and "Sign up" from 360 px', async ({ page }) => {
  for (const [width, names] of [
    [320, ['Sign in']],
    [360, ['Sign in', 'Sign up']],
    [1280, ['Sign in', 'Sign up']],
  ] as const) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['/', '/privacy', '/no-such-page']) {
      await page.goto(path, { waitUntil: 'networkidle' });
      await expect(header(page).getByRole('button'), path).toHaveText([...names]);
      expect(await scrollsSideways(page), path).toBe(false);
      expect(await seriousAccessibilityFaults(page), path).toEqual([]);
    }
  }
});

test('in a window too small for it, the header scrolls away', async ({ page }) => {
  await openPrivacy(page, { width: 320, height: 250 });
  await toTheEnd(page);
  expect((await rect(header(page))).y).toBeLessThan(0);
});

test('with text at 200% the menu takes the row’s place, with nothing cut off', async ({ page }) => {
  const browser = await page.context().newCDPSession(page);
  await browser.send('Page.setFontSizes', { fontSizes: { standard: 32 } });
  await signInAs(page, 'administrator');
  for (const size of [NARROW_SCREEN, PHONE, DESKTOP]) {
    await page.setViewportSize(size);
    for (const path of ['/', '/account', '/privacy']) {
      const at = `${path} at ${size.width}`;
      await page.goto(path, { waitUntil: 'networkidle' });
      await menu(page).click();
      await expect(links(page), at).toHaveText([...MENUS.administrator]);
      await expect(signOut(page), at).toBeInViewport();
      expect(await scrollsSideways(page), at).toBe(false);
    }
  }
});

test('a chapter chosen in a fast track is below the header', async ({ page }) => {
  await signInAs(page, 'guest');
  for (const size of [PHONE, ON_ITS_SIDE, DESKTOP]) {
    await page.setViewportSize(size);
    await page.goto('/fast-tracks/didache');
    const heading = page.getByRole('heading', { level: 2, name: /^Chapter 9 / });
    await page.getByRole('button', { name: 'Chapter 9: The Thanksgiving' }).click();
    await expect(heading).toBeFocused();
    await expect(heading).toBeInViewport({ ratio: 0.99 });
    expect((await rect(heading)).y).toBeGreaterThanOrEqual(await headerBottom(page));
  }
});

test('going back by keyboard, the focus is never behind the header', async ({ page }) => {
  await signInAs(page, 'guest');
  await page.setViewportSize(PHONE);
  await page.goto('/fast-tracks/didache', { waitUntil: 'networkidle' });
  await page.getByRole('contentinfo').getByRole('link').focus();
  const bottom = await headerBottom(page);
  const present = page.locator(':focus');
  let checked = 0;
  for (let press = 0; press < 60; press += 1) {
    await page.keyboard.press('Shift+Tab');
    // What is in the header itself is rightly there.
    if ((await header(page).locator(':focus').count()) > 0) break;
    expect((await rect(present)).y, `press ${press}`).toBeGreaterThanOrEqual(bottom - 0.5);
    checked += 1;
  }
  expect(checked).toBeGreaterThan(10);
  expect(await scrolled(page)).toBeGreaterThanOrEqual(0);
});

test('the list of weeks and the editor’s tools stay below the header', async ({ page }) => {
  // Low, so that the pages are long enough to scroll.
  await page.setViewportSize({ width: 1280, height: 270 });
  await signInAs(page, 'teacher');
  const text = await startText(page, 'A long text');
  await text.focus();
  for (let line = 0; line < 20; line += 1) await page.keyboard.press('Enter');
  const tools = page.locator('.text-tools');
  // Well into the editor, so that without the header the tools would be at the very top.
  await page.evaluate(
    "window.scrollBy(0, document.querySelector('.text-editor').getBoundingClientRect().top + 200)",
  );
  await expect.poll(async () => (await rect(tools)).y).toBe(64);

  await page.goto(`/courses/${CLASS}/${YEAR}/weeks/${WEEK_ONE}`, { waitUntil: 'networkidle' });
  const weeks = page.locator('.week-list');
  await toTheEnd(page);
  expect(await scrolled(page)).toBeGreaterThan(0);
  expect((await rect(weeks)).y).toBeGreaterThanOrEqual(64);
});
