// The Irenaeus fast track in a real browser, under the site's real security rules
// (specs/017-irenaeus FR-009 to FR-011, FR-016 to FR-018, SC-004 to SC-008), and its chapter
// bar (specs/018-irenaeus-chapters FR-004, FR-005, FR-014, FR-016, FR-017).
import type { BrowserContext, Page } from '@playwright/test';
import { NARROW_SCREEN, scrollsSideways, seriousAccessibilityFaults } from '../e2e/brand-checks.ts';
import { expect, signInAs, test } from './site.ts';

const TITLE = 'Irenaeus: Against Heresies';
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

const stop = (page: Page, n: number) => page.locator('.ir-stop').nth(n - 1);
const heading = (page: Page, name: RegExp) => page.getByRole('heading', { level: 2, name });
const passage = (page: Page, id: string) => page.locator(`#v-${id}`);
const searchBox = (page: Page) => page.getByRole('searchbox', { name: 'Search all five books' });
const count = (page: Page) => page.locator('.ir-count');

/** The books asked for, in order. */
function watchBooks(page: Page) {
  const asked: number[] = [];
  page.on('request', (request) => {
    const found = /\/assets\/book-(\d)-[\w-]+\.json$/.exec(new URL(request.url()).pathname);
    if (found) asked.push(Number(found[1]));
  });
  return asked;
}

/** Refuses a book the first time only. */
async function failOnce(page: Page, book: number) {
  let failed = false;
  await page.route(new RegExp(`/assets/book-${book}-[\\w-]+\\.json$`), (route) => {
    if (failed) return route.continue();
    failed = true;
    return route.fulfill({ status: 500, body: '' });
  });
}

async function openIrenaeus(page: Page) {
  await signInAs(page, 'guest');
  await page.goto('/fast-tracks/irenaeus');
  await expect(passage(page, '1-8-1')).toBeVisible();
}

/** Answers for the Bible sites, so that nothing leaves this computer. */
const standIn = (context: BrowserContext) =>
  context.route(/^https:\/\/www\.(biblegateway|bible)\.com\//, (route) =>
    route.fulfill({ contentType: 'text/plain', body: 'A Bible passage.' }),
  );

test('a guest comes from the banner, and only what is needed is fetched', async ({ page }) => {
  const asked = watchBooks(page);
  await signInAs(page, 'guest');
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.goto('/fast-tracks', { waitUntil: 'networkidle' });
  expect(asked).toEqual([]);
  await page.goto('/', { waitUntil: 'networkidle' });
  const banner = page.locator('.fast-banner');
  await expect(banner.getByRole('heading', { name: TITLE })).toBeVisible();
  await expect(banner.getByRole('link', { name: 'All fast tracks' })).toBeVisible();
  await banner.getByRole('link', { name: 'Open this fast track' }).click();

  await expect(passage(page, '1-8-1')).toBeVisible();
  await expect(page).toHaveTitle(`${TITLE} · HS-SSOM`);
  await expect(page.getByRole('heading', { level: 1, name: TITLE })).toHaveCount(1);
  expect(asked).toEqual([1]);

  await page.getByRole('button', { name: 'Begin the walk' }).click();
  await expect(heading(page, /^Five books, five peaks$/)).toBeFocused();

  await stop(page, 5).click();
  await expect(heading(page, /^Book III, chapter 18 /)).toBeFocused();
  await expect(heading(page, /^Book III, chapter 18 /)).toBeInViewport();
  await expect(passage(page, '3-18-7')).toBeVisible();
  await stop(page, 3).focus();
  await page.keyboard.press('Enter');
  await expect(heading(page, /^Book II, chapter 1 /)).toBeFocused();
  await stop(page, 9).focus();
  await page.keyboard.press('Space');
  await expect(heading(page, /^Book V, chapter 36 /)).toBeFocused();
  await expect(passage(page, '5-36-3')).toBeVisible();
  await page.getByRole('button', { name: 'Back to chapter 35' }).click();
  await expect(heading(page, /^Book V, chapter 35 /)).toBeFocused();
  await page.getByRole('button', { name: /^Book IV/ }).click();
  await expect(passage(page, '4-15-1')).toBeVisible();
  // Each book once.
  expect(asked).toEqual([1, 3, 2, 5, 4]);
});

test('each of the five books can be read to its end', async ({ page }) => {
  const asked = watchBooks(page);
  await openIrenaeus(page);
  await page.getByRole('button', { name: 'Read it all' }).click();
  const chapters = [32, 36, 26, 42, 37];
  for (const [index, numeral] of ROMAN.entries()) {
    await page.getByRole('button', { name: `Book ${numeral}`, exact: true }).click();
    await expect(page.locator('.ir-whole .ir-chapter')).toHaveCount(chapters[index]!);
  }
  expect(asked).toEqual([1, 2, 3, 4, 5]);
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 800 }, isMobile: true });

  test('a stop opens when touched', async ({ page }) => {
    await openIrenaeus(page);
    await stop(page, 2).tap();
    await expect(heading(page, /^Book I, chapter 10 /)).toBeFocused();
    // Further along the picture, which scrolls sideways inside itself.
    await stop(page, 9).tap();
    await expect(passage(page, '5-36-3')).toBeVisible();
    expect(await scrollsSideways(page)).toBe(false);
  });
});

test('a search across the books leads to a passage', async ({ page }) => {
  const asked = watchBooks(page);
  await openIrenaeus(page);
  await searchBox(page).fill('Polycarp');
  await expect(count(page)).toHaveText(/^\d+ passages found/);
  expect([...asked].sort()).toEqual([1, 2, 3, 4, 5]);
  await page.getByRole('button', { name: /^III\.3\.4/ }).click();
  const found = passage(page, '3-3-4');
  await expect(found).toBeFocused();
  await expect(found).toBeInViewport();
  await expect(found.locator('mark').first()).toHaveText('Polycarp');
  const bar = page.locator('#ir-chapters');
  await expect(bar.locator('.ir-entry[aria-current]')).toContainText('Chapter 3');
  await expect(bar).toContainText('Chapters in Book III');
  await page.getByRole('button', { name: 'Back to chapter 2' }).click();
  await expect(heading(page, /^Book III, chapter 2 /)).toBeFocused();
});

test('a note and a Bible reference open and close, and a Bible link keeps the choice', async ({
  page,
  context,
}) => {
  await standIn(context);
  await openIrenaeus(page);
  const box = page.getByRole('dialog');
  for (const name of [/^Note \d+$/, /^Bible reference \d+$/]) {
    const button = page.locator('.ir-chapter').getByRole('button', { name }).first();
    await button.click();
    await expect(box.getByRole('heading')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(box).toHaveCount(0);
    await expect(button).toBeFocused();
    await page.keyboard.press('Enter');
    await box.getByRole('button', { name: 'Close' }).click();
    await expect(button).toBeFocused();
  }

  const link = page.getByRole('link', { name: '2 Timothy 2:15 (opens a Bible site)' });
  const opensAt = async (address: string) => {
    await expect(link).toHaveAttribute('href', address);
    const [tab] = await Promise.all([context.waitForEvent('page'), link.click()]);
    await tab.waitForLoadState();
    expect(tab.url()).toBe(address);
    expect(await tab.evaluate('window.opener === null')).toBe(true);
    await tab.close();
  };
  await opensAt('https://www.biblegateway.com/passage/?search=2+Timothy+2%3A15&version=KJV');
  const choice = page.getByRole('combobox', { name: 'Open Bible links in' });
  await choice.selectOption('youversion');
  await opensAt('https://www.bible.com/bible/1/2TI.2.15.KJV');
  await page.reload();
  await expect(choice).toHaveValue('youversion');
});

test('a book that fails once is shown after one try again', async ({ page }) => {
  const asked = watchBooks(page);
  await failOnce(page, 1);
  await signInAs(page, 'guest');
  await page.goto('/fast-tracks/irenaeus');
  await expect(page.getByRole('alert')).toContainText('Book I could not be loaded.');
  await expect(page.getByRole('heading', { level: 3, name: 'The king and the fox' })).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(heading(page, /^Book I, chapter 8 /)).toBeFocused();
  await expect(passage(page, '1-8-1')).toBeVisible();
  expect(asked).toEqual([1, 1]);
});

test('a search that misses a book shows nothing until it is tried again', async ({ page }) => {
  await openIrenaeus(page);
  const asked = watchBooks(page);
  await failOnce(page, 4);
  await searchBox(page).fill('church');
  await expect(page.getByRole('alert')).toContainText('The search needs all five books');
  await expect(page.locator('.ir-found')).toHaveCount(0);
  asked.length = 0;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(searchBox(page)).toBeFocused();
  await expect(count(page)).toHaveText(/passages found, showing 30$/);
  expect(asked).toEqual([4]);
});

/** Pairs of labels, stops, and the title that lie on each other. */
const overlaps = (page: Page) =>
  page.evaluate<string[]>(`(() => {
    const boxes = [...document.querySelectorAll('.ir-tag, .ir-stop circle, .ir-scene-title h2, .ir-scene-title p')]
      .map((el) => ({
        el,
        of: el.closest('.ir-place'),
        name: el.textContent || 'stop',
        // The words themselves, not the block that holds them.
        rect: (() => {
          if (!el.closest('.ir-scene-title')) return el.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getBoundingClientRect();
        })(),
      }));
    const found = [];
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
      if (a.of && a.of === b.of) return;
      const x = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left);
      const y = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
      if (x > 1 && y > 1) found.push(a.name + ' / ' + b.name);
    }));
    return found;
  })()`);

for (const width of [320, 820, 1280]) {
  test(`at ${width} px the page does not scroll sideways, and nothing overlaps`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await openIrenaeus(page);
    await page.evaluate('document.fonts.ready');
    expect(await scrollsSideways(page)).toBe(false);
    expect(await overlaps(page)).toEqual([]);
    if (width === NARROW_SCREEN.width) {
      expect(
        await page.evaluate<boolean>(
          "((map) => map.scrollWidth > map.clientWidth)(document.querySelector('.ir-map'))",
        ),
      ).toBe(true);
    }
    await page.getByRole('button', { name: 'Read it all' }).click();
    await searchBox(page).fill('church');
    await expect(count(page)).toHaveText(/showing 30$/);
    await passage(page, '1-8-1')
      .getByRole('button', { name: /^Note / })
      .first()
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(await scrollsSideways(page)).toBe(false);
  });
}

test('it has no serious accessibility fault', async ({ page }) => {
  await openIrenaeus(page);
  expect(await seriousAccessibilityFaults(page)).toEqual([]);
  await passage(page, '1-8-1')
    .getByRole('button', { name: /^Note / })
    .first()
    .click();
  expect(await seriousAccessibilityFaults(page)).toEqual([]);
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await searchBox(page).fill('mosaic');
  await expect(count(page)).toHaveText(/found/);
  expect(await seriousAccessibilityFaults(page)).toEqual([]);
});

test('a waiting person is refused, and fetches no book', async ({ page }) => {
  const asked = watchBooks(page);
  await signInAs(page, 'waiting');
  await page.goto('/fast-tracks/irenaeus', { waitUntil: 'networkidle' });
  await expect(page.getByText('You do not have access to this page.')).toBeVisible();
  expect(asked).toEqual([]);
});

/* The chapter bar */

const DESKTOP = { width: 1240, height: 860 };
const PHONE = { width: 390, height: 800 };
const BOOK_STARTS = [8, 1, 1, 15, 2];
const LAST = [31, 35, 25, 41, 36];
/** A chapter of each book that has no stop. */
const NO_STOP = [31, 35, 25, 41, 35];

const bar = (page: Page) => page.locator('#ir-chapters');
const box = (page: Page) => page.locator('.ir-box');
const row = (page: Page) => page.locator('.ir-row');
const list = (page: Page) => page.locator('.ir-all');
const present = (page: Page) => page.locator('.ir-entry[aria-current="true"]');
const entryAt = (page: Page, chapter: number) =>
  bar(page)
    .locator('.ir-entry')
    .filter({ has: page.getByText(chapter ? `Chapter ${chapter}` : 'Preface', { exact: true }) });
const bookButton = (page: Page, book: number) => page.locator('.ir-partbar button').nth(book - 1);
const listButton = (page: Page) =>
  page.getByRole('button', { name: /^(All \d+ chapters|Close the list)$/ });

/** The chapter bar, whole, and the first line of the focused heading are both on the screen. */
async function barAndHeadingShow(page: Page, name: RegExp) {
  await expect(heading(page, name)).toBeFocused();
  // Not quite 1: the page scrolls by whole pixels, and the bar may begin within one.
  await expect(bar(page)).toBeInViewport({ ratio: 0.99 });
  await expect(heading(page, name).locator('span')).toBeInViewport({ ratio: 1 });
}

/** Entries whose words are wider or taller than the entry. */
const cutEntries = (page: Page) =>
  page.evaluate<string[]>(`[...document.querySelectorAll('.ir-entry')]
    .filter((one) => one.scrollWidth > one.clientWidth || one.scrollHeight > one.clientHeight)
    .map((one) => one.textContent)`);

for (const size of [DESKTOP, PHONE]) {
  test(`at ${size.width} by ${size.height} the bar and the heading are both on the screen`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openIrenaeus(page);
    await page.evaluate('document.fonts.ready');
    for (const [index, chapter] of BOOK_STARTS.entries()) {
      await bookButton(page, index + 1).click();
      await barAndHeadingShow(page, new RegExp(`^Book ${ROMAN[index]}, chapter ${chapter}\\b`));
    }
    // The longest headings.
    for (const [book, numeral] of [
      [1, 'I'],
      [4, 'IV'],
    ] as const) {
      await bookButton(page, book).click();
      await (size === PHONE ? box(page) : listButton(page)).click();
      await entryAt(page, 7).click();
      await barAndHeadingShow(page, new RegExp(`^Book ${numeral}, chapter 7\\b`));
    }
  });
}

test('a wide screen has the row of six, and a phone the box', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await openIrenaeus(page);
  await expect(row(page).locator('.ir-entry')).toHaveCount(6);
  for (const entry of await row(page).locator('.ir-entry').all()) await expect(entry).toBeVisible();
  await expect(box(page)).toBeHidden();
  await expect(list(page)).toHaveCount(0);
  await page.setViewportSize({ width: 1024, height: 800 });
  await expect(row(page)).toBeVisible();
  expect(await cutEntries(page)).toEqual([]);
  await page.setViewportSize(PHONE);
  await expect(box(page)).toBeVisible();
  await expect(row(page)).toBeHidden();
  await expect(listButton(page)).toBeHidden();
  // The keyboard comes back to the box.
  await box(page).focus();
  await page.keyboard.press('Enter');
  await expect(present(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(box(page)).toBeFocused();
  await expect(list(page)).toHaveCount(0);
});

for (const width of [PHONE.width, NARROW_SCREEN.width]) {
  test.describe(`by touch at ${width} px`, () => {
    test.use({ hasTouch: true, isMobile: true, viewport: { width, height: 800 } });

    test('a chapter without a stop opens in each book, and nothing is cut off', async ({
      page,
    }) => {
      await openIrenaeus(page);
      await page.evaluate('document.fonts.ready');
      for (const [index, chapter] of NO_STOP.entries()) {
        await bookButton(page, index + 1).tap();
        await box(page).tap();
        await expect(present(page)).toBeFocused();
        await expect(present(page)).toBeInViewport();
        await expect(list(page).locator('.ir-entry')).toHaveCount(LAST[index]! + 1);
        expect(await scrollsSideways(page)).toBe(false);
        expect(await cutEntries(page)).toEqual([]);
        await entryAt(page, chapter).tap();
        await expect(
          heading(page, new RegExp(`^Book ${ROMAN[index]}, chapter ${chapter}\\b`)),
        ).toBeFocused();
        await expect(list(page)).toHaveCount(0);
        await expect(box(page)).toContainText(`chapter ${chapter}`);
        expect(await scrollsSideways(page)).toBe(false);
      }
    });
  });
}

test('the chapter bar works by keyboard alone', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await openIrenaeus(page);
  await listButton(page).focus();
  await page.keyboard.press('Enter');
  await expect(present(page)).toBeFocused();
  await expect(present(page)).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(listButton(page)).toBeFocused();
  await expect(list(page)).toHaveCount(0);
  await page.keyboard.press('Space');
  await page.keyboard.press('Shift+Tab');
  await expect(entryAt(page, 7)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(heading(page, /^Book I, chapter 7 /)).toBeFocused();

  const later = page.getByRole('button', { name: 'Later chapters' });
  await later.focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press('Enter');
  await expect(later).toBeFocused();
  await expect(later).toHaveAttribute('aria-disabled', 'true');
  await expect(row(page).locator('.ir-entry').last()).toContainText('Chapter 31');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(heading(page, /^Book I, chapter 31 /)).toBeFocused();
  await page.getByRole('button', { name: 'On to Book II, preface' }).focus();
  await page.keyboard.press('Enter');
  await expect(heading(page, /^Book II Preface$/)).toBeFocused();
});

test('looking through the chapters fetches no book, and opening one fetches its own', async ({
  page,
}) => {
  const asked = watchBooks(page);
  await openIrenaeus(page);
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Later chapters' }).click();
  await listButton(page).click();
  await expect(list(page).locator('.ir-entry')).toHaveCount(32);
  await listButton(page).click();
  await page.waitForLoadState('networkidle');
  expect(asked).toEqual([1]);
  await entryAt(page, 31).click();
  await bookButton(page, 2).click();
  await expect(passage(page, '2-1-1')).toBeVisible();
  await listButton(page).click();
  await entryAt(page, 22).click();
  await expect(heading(page, /^Book II, chapter 22 /)).toBeFocused();
  expect(asked).toEqual([1, 2]);
});

for (const size of [DESKTOP, PHONE]) {
  test(`at ${size.width} px the chapter bar has no serious accessibility fault`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openIrenaeus(page);
    expect(await seriousAccessibilityFaults(page)).toEqual([]);
    await (size === PHONE ? box(page) : listButton(page)).click();
    await expect(list(page)).toBeVisible();
    expect(await seriousAccessibilityFaults(page)).toEqual([]);
  });
}
