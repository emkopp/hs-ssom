// The Didache in a real browser, under the site's real security rules
// (specs/016-fast-tracks FR-021, FR-022, SC-006, SC-007).
import type { BrowserContext, Page } from '@playwright/test';
import { NARROW_SCREEN, scrollsSideways, seriousAccessibilityFaults } from '../e2e/brand-checks.ts';
import { expect, signInAs, test } from './site.ts';

const stop = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 2, name });
const FIRST = 'Chapter 1 Two ways, and love first';

async function openDidache(page: Page) {
  await signInAs(page, 'guest');
  await page.goto('/fast-tracks/didache');
  await expect(heading(page, FIRST)).toBeVisible();
}

/** Answers for the Bible sites, so that nothing leaves this computer. */
const standIn = (context: BrowserContext) =>
  context.route(/^https:\/\/www\.(biblegateway|bible)\.com\//, (route) =>
    route.fulfill({ contentType: 'text/plain', body: 'A Bible passage.' }),
  );

test('a guest walks the road by mouse and keyboard', async ({ page }) => {
  await openDidache(page);
  await expect(page).toHaveTitle('The Didache · HS-SSOM');

  await stop(page, 'Chapter 9: The Thanksgiving').click();
  await expect(heading(page, 'Chapter 9 The Thanksgiving')).toBeFocused();
  await expect(heading(page, 'Chapter 9 The Thanksgiving')).toBeInViewport();
  await expect(stop(page, 'Chapter 9: The Thanksgiving')).toHaveAttribute('aria-current', 'step');

  for (const key of ['Enter', 'Space']) {
    await stop(page, 'Chapter 5: The way of death').focus();
    await page.keyboard.press(key);
    await expect(heading(page, 'Chapter 5 The way of death')).toBeFocused();
    await stop(page, 'Chapter 7: Baptism').focus();
    await page.keyboard.press(key);
    await expect(heading(page, 'Chapter 7 Baptism')).toBeFocused();
  }

  await page.getByRole('button', { name: 'On to 8: Fasting and prayer' }).click();
  await expect(heading(page, 'Chapter 8 Fasting and prayer')).toBeFocused();
  await page.getByRole('button', { name: /^How it ends/ }).click();
  await expect(heading(page, 'Chapter 16 Watch for the Lord')).toBeFocused();

  await page.getByRole('button', { name: 'Read it all' }).click();
  await expect(page.getByRole('heading', { level: 2, name: /^Chapter \d+ / })).toHaveCount(16);
  await page.getByRole('button', { name: 'Go stop by stop' }).click();
  await expect(page.getByRole('heading', { level: 2, name: /^Chapter \d+ / })).toHaveCount(1);
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 800 }, isMobile: true });

  test('a stop opens when touched', async ({ page }) => {
    await openDidache(page);
    await stop(page, 'Chapter 2: Do no harm').tap();
    await expect(heading(page, 'Chapter 2 Do no harm')).toBeFocused();
    // Further along the road, which scrolls sideways inside its picture.
    await stop(page, 'Chapter 16: Watch for the Lord').tap();
    await expect(heading(page, 'Chapter 16 Watch for the Lord')).toBeFocused();
    expect(await scrollsSideways(page)).toBe(false);
  });
});

test('a search leads to its verse, and a note opens and closes', async ({ page }) => {
  await openDidache(page);
  await page.getByRole('searchbox', { name: 'Search the whole text' }).fill('trumpet');
  await expect(page.getByRole('status')).toHaveText(/^\d+ verses found$/);
  await page.getByRole('button', { name: /^16\.6/ }).click();
  await expect(heading(page, 'Chapter 16 Watch for the Lord')).toBeVisible();
  const verse = page.locator('#v-16-6');
  await expect(verse).toBeFocused();
  await expect(verse).toBeInViewport();
  await expect(verse.locator('mark')).toHaveText('trumpet');

  const number = verse.getByRole('button', { name: /^Note / }).first();
  await number.click();
  const box = page.getByRole('dialog');
  await expect(box.getByRole('heading')).toBeFocused();
  await expect(box).toContainText('on chapter 16');
  await page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);
  await expect(number).toBeFocused();

  await page.keyboard.press('Enter');
  await box.getByRole('button', { name: 'Close' }).click();
  await expect(number).toBeFocused();
});

test('a Bible link opens its passage in a new tab, at the site chosen and kept', async ({
  page,
  context,
}) => {
  await standIn(context);
  await openDidache(page);
  const link = page.getByRole('link', { name: 'Jeremiah 21:8 (opens a Bible site)' });

  const opensAt = async (address: string) => {
    await expect(link).toHaveAttribute('href', address);
    const [tab] = await Promise.all([context.waitForEvent('page'), link.click()]);
    await tab.waitForLoadState();
    expect(tab.url()).toBe(address);
    expect(await tab.evaluate('window.opener === null')).toBe(true);
    await tab.close();
  };

  await opensAt('https://www.biblegateway.com/passage/?search=Jeremiah+21%3A8&version=KJV');
  const choice = page.getByRole('combobox', { name: 'Open Bible links in' });
  await choice.selectOption('youversion');
  await opensAt('https://www.bible.com/bible/1/JER.21.8.KJV');

  await page.reload();
  await expect(choice).toHaveValue('youversion');
  await expect(link).toHaveAttribute('href', 'https://www.bible.com/bible/1/JER.21.8.KJV');
});

test('it fits a narrow screen, and only the road scrolls sideways', async ({ page }) => {
  await page.setViewportSize(NARROW_SCREEN);
  await openDidache(page);
  expect(await scrollsSideways(page)).toBe(false);
  expect(
    await page.evaluate<boolean>(
      "((map) => map.scrollWidth > map.clientWidth)(document.querySelector('.map'))",
    ),
  ).toBe(true);

  await page.getByRole('searchbox').fill('the');
  await page.getByRole('button', { name: 'Read it all' }).click();
  expect(await scrollsSideways(page)).toBe(false);
  await page.getByRole('button', { name: 'Note 1', exact: true }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await scrollsSideways(page)).toBe(false);
});

test('it has no serious accessibility fault', async ({ page }) => {
  await openDidache(page);
  expect(await seriousAccessibilityFaults(page)).toEqual([]);
  // The dark side road, with a note open.
  await stop(page, 'Chapter 5: The way of death').click();
  await page.getByRole('button', { name: 'Note 1', exact: true }).click();
  expect(await seriousAccessibilityFaults(page)).toEqual([]);
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await page.getByRole('searchbox').fill('love');
  await page.getByRole('button', { name: 'Read it all' }).click();
  expect(await seriousAccessibilityFaults(page)).toEqual([]);
});

test('a waiting person is refused, and fetches none of the text', async ({ page }) => {
  const scripts: string[] = [];
  page.on('request', (request) => scripts.push(new URL(request.url()).pathname));
  await signInAs(page, 'waiting');
  await page.goto('/fast-tracks/didache');
  await expect(page.getByText('You do not have access to this page.')).toBeVisible();
  // The page's own address names it too, so only the site's files count.
  expect(scripts.filter((path) => path.startsWith('/assets/') && path.includes('didache'))).toEqual(
    [],
  );
});

test('a support person may open it', async ({ page }) => {
  await signInAs(page, 'support');
  await page.goto('/fast-tracks/didache');
  await expect(heading(page, FIRST)).toBeVisible();
});
