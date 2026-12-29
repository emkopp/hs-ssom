// The Irenaeus fast track in a real browser, under the site's real security rules
// (docs/specs/017-irenaeus FR-009 to FR-011, FR-016 to FR-018, SC-004 to SC-008), its chapter
// bar (docs/specs/018-irenaeus-chapters FR-004, FR-005, FR-014, FR-016, FR-017), and the page
// address and the links of docs/specs/019-irenaeus-place (FR-001, FR-002, FR-006 to FR-010).
import type { BrowserContext, Locator, Page } from '@playwright/test';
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
  for (const [index] of ROMAN.entries()) {
    await bookButton(page, index + 1).click();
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

/* The layout by width */

const note = (page: Page) => page.locator('.ir-side');
const firstPassage = (page: Page) => page.locator('.ir-v').first();
const rectOf = async (locator: Locator) => (await locator.boundingBox())!;
/** How far below the header's lower edge, where the page now starts, something begins. */
const fromTheTop = async (locator: Locator) =>
  (await rectOf(locator)).y - (await rectOf(locator.page().locator('.site-header'))).height;

test('in one column the topic note comes under the heading, and in two beside it', async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await openIrenaeus(page);
  // A stop, and a chapter that has a note but no stop.
  for (const id of ['1-8-1', '3-11-1']) {
    if (id === '3-11-1') {
      await bookButton(page, 3).click();
      await box(page).click();
      await entryAt(page, 11).click();
    }
    await expect(passage(page, id)).toBeVisible();
    // 800 px is 50em, the widest that has one column.
    for (const width of [PHONE.width, NARROW_SCREEN.width, 800, 801, 1280, PHONE.width]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(page.locator('.ir-chapter .ir-side')).toHaveCount(width > 800 ? 0 : 1);
      await expect(note(page)).toHaveCount(1);
      const kind = await rectOf(page.locator('.ir-heading-kind'));
      const topic = await rectOf(note(page));
      const text = await rectOf(firstPassage(page));
      if (width > 800) {
        expect(topic.x).toBeGreaterThan(text.x + text.width);
      } else {
        expect(topic.y).toBeGreaterThanOrEqual(kind.y + kind.height);
        expect(text.y).toBeGreaterThanOrEqual(topic.y + topic.height);
        expect(await scrollsSideways(page)).toBe(false);
      }
    }
  }
  // The keyboard meets the note's links before the text's notes, as they are seen.
  await heading(page, /^Book III, chapter 11 /).focus();
  await page.keyboard.press('Tab');
  expect(await page.evaluate("document.activeElement.closest('.ir-side') !== null")).toBe(true);
  expect(await seriousAccessibilityFaults(page)).toEqual([]);
});

/** Whether the marked stop, with its label, is wholly inside the picture's own view. */
const stopInView = (page: Page) =>
  page.evaluate<boolean>(`(() => {
    const view = document.querySelector('.ir-map').getBoundingClientRect();
    const place = document.querySelector('.ir-stop[aria-current]').closest('.ir-place').getBoundingClientRect();
    return place.left >= view.left && place.right <= view.right;
  })()`);
const scrolledBy = (page: Page) =>
  page.evaluate<number>("document.querySelector('.ir-map').scrollLeft");

for (const width of [PHONE.width, NARROW_SCREEN.width]) {
  for (const motion of ['no-preference', 'reduce'] as const) {
    test(`at ${width} px the picture brings the stop into view, motion ${motion}`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: motion });
      await page.setViewportSize({ width, height: 800 });
      await openIrenaeus(page);
      for (const book of [5, 1, 4, 3, 2]) {
        await bookButton(page, book).click();
        await expect.poll(() => stopInView(page)).toBe(true);
        // The page and the focus are where a move leaves them.
        await barAndHeadingShow(page, new RegExp(`^Book ${ROMAN[book - 1]}, chapter `));
      }
      await bookButton(page, 5).click();
      await expect.poll(() => stopInView(page)).toBe(true);
      // By "Back": V.2 to V.1, which has no stop, leaves the picture as it is.
      await page.waitForTimeout(500);
      const left = await scrolledBy(page);
      expect(left).toBeGreaterThan(0);
      await page.getByRole('button', { name: 'Back to chapter 1' }).click();
      await expect(heading(page, /^Book V, chapter 1 /)).toBeFocused();
      await page.waitForTimeout(500);
      expect(await scrolledBy(page)).toBe(left);
      expect(await scrollsSideways(page)).toBe(false);
    });
  }
}

const WIDE = [
  { width: 1366, height: 650 },
  { width: 1280, height: 800 },
  DESKTOP,
  { width: 1024, height: 768 },
];
const partbar = (page: Page) => page.locator('.ir-partbar');

/** The book buttons at the top, and they, the bar, and the whole heading on the screen. */
async function booksBarAndHeadingShow(page: Page, name: RegExp) {
  await expect(heading(page, name)).toBeFocused();
  await expect(heading(page, name)).toBeInViewport({ ratio: 0.99 });
  await expect(bar(page)).toBeInViewport({ ratio: 0.99 });
  await expect(partbar(page)).toBeInViewport({ ratio: 0.99 });
  expect(Math.abs(await fromTheTop(partbar(page)))).toBeLessThan(2);
}

for (const size of WIDE) {
  test(`at ${size.width} by ${size.height} a move keeps the book buttons in view`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openIrenaeus(page);
    await page.evaluate('document.fonts.ready');
    for (const [index, chapter] of BOOK_STARTS.entries()) {
      await bookButton(page, index + 1).click();
      await expect(passage(page, `${index + 1}-${chapter}-1`)).toBeVisible();
      await booksBarAndHeadingShow(
        page,
        new RegExp(`^Book ${ROMAN[index]}, chapter ${chapter}\\b`),
      );
    }
    // The longest headings, from the list, and with Back and On once their book has arrived.
    for (const [book, numeral] of [
      [1, 'I'],
      [4, 'IV'],
    ] as const) {
      await bookButton(page, book).click();
      await listButton(page).click();
      await entryAt(page, 7).click();
      const seventh = new RegExp(`^Book ${numeral}, chapter 7\\b`);
      await expect(passage(page, `${book}-7-1`)).toBeVisible();
      await booksBarAndHeadingShow(page, seventh);
      await page.getByRole('button', { name: 'On to chapter 8' }).click();
      await page.getByRole('button', { name: 'Back to chapter 7' }).click();
      await booksBarAndHeadingShow(page, seventh);
    }
  });
}

test('below the width of the row, and in a low window, the bar is at the top', async ({ page }) => {
  // 1023 px has the box; the wide window is too low for the book buttons as well.
  // The last has 370 px below the header, which is 64 px high there.
  for (const size of [PHONE, { width: 1023, height: 768 }, { width: 1280, height: 434 }]) {
    await page.setViewportSize(size);
    await openIrenaeus(page);
    await page.evaluate('document.fonts.ready');
    await bookButton(page, 3).click();
    await expect(passage(page, '3-1-1')).toBeVisible();
    await bookButton(page, 1).click();
    await barAndHeadingShow(page, /^Book I, chapter 8\b/);
    expect(Math.abs(await fromTheTop(bar(page)))).toBeLessThan(2);
  }
});

test('where the header leaves no room for the bar, the heading shows alone', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 370 });
  await openIrenaeus(page);
  await page.evaluate('document.fonts.ready');
  await bookButton(page, 3).click();
  await expect(passage(page, '3-1-1')).toBeVisible();
  await bookButton(page, 1).click();
  const chosen = heading(page, /^Book I, chapter 8\b/);
  await expect(chosen).toBeFocused();
  await expect(chosen.locator('span')).toBeInViewport({ ratio: 1 });
  expect(await fromTheTop(chosen)).toBeGreaterThanOrEqual(0);
});

/** The tap area of each note marker, and the pairs of areas that lie on each other. */
const targets = (page: Page) =>
  page.evaluate<{ count: number; sizes: string[]; covered: string[] }>(`(() => {
    const areas = [...document.querySelectorAll('.ir-fn')].map((button) => {
      const own = button.getBoundingClientRect();
      const after = getComputedStyle(button, '::after');
      const width = parseFloat(after.width);
      const height = parseFloat(after.height);
      const x = own.left + own.width / 2;
      const y = own.top + own.height / 2 + window.scrollY;
      return {
        name: button.closest('.ir-v')?.id + ' ' + button.getAttribute('aria-label'),
        size: width.toFixed(1) + ' x ' + height.toFixed(1),
        left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2,
      };
    });
    areas.sort((a, b) => a.top - b.top);
    const covered = [];
    areas.forEach((a, i) => {
      for (let j = i + 1; j < areas.length && areas[j].top < a.bottom - 0.5; j++) {
        const b = areas[j];
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5) covered.push(a.name + ' / ' + b.name);
      }
    });
    return { count: areas.length, sizes: [...new Set(areas.map((one) => one.size))], covered };
  })()`);

/** Markers of the chapter shown where a tap near a corner of the area would not reach it. */
const missed = (page: Page) =>
  page.evaluate<string[]>(`(() => [...document.querySelectorAll('.ir-fn')].filter((button) => {
    button.scrollIntoView({ block: 'center' });
    const own = button.getBoundingClientRect();
    const x = own.left + own.width / 2;
    const y = own.top + own.height / 2;
    return [[-21, -13], [21, -13], [-21, 13], [21, 13], [0, 0]].some(
      ([dx, dy]) => document.elementFromPoint(x + dx, y + dy) !== button,
    );
  }).map((button) => button.getAttribute('aria-label')))()`);

for (const width of [NARROW_SCREEN.width, PHONE.width, 1024, 1280]) {
  test(`at ${width} px a note marker takes a tap of 44 px, and none covers another`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: 800 });
    await openIrenaeus(page);
    await page.evaluate('document.fonts.ready');
    expect(await missed(page)).toEqual([]);
    await page.getByRole('button', { name: 'Read it all' }).click();
    for (const [index] of ROMAN.entries()) {
      await bookButton(page, index + 1).click();
      await expect(page.locator('.ir-whole .ir-chapter')).toHaveCount(LAST[index]! + 1);
      const found = await targets(page);
      expect(found.count).toBeGreaterThan(100);
      // 44 px wide, and as high as a line; the one beside II.2's heading is 44 px both ways.
      expect(found.sizes.sort()).toEqual(
        index === 1 ? ['44.0 x 28.8', '44.0 x 44.0'] : ['44.0 x 28.8'],
      );
      expect(found.covered).toEqual([]);
    }
  });
}

test('the boxes of the full list are equally high in each row', async ({ page }) => {
  for (const width of [1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await openIrenaeus(page);
    await page.evaluate('document.fonts.ready');
    for (const book of [1, 2, 3, 4, 5]) {
      await bookButton(page, book).click();
      await listButton(page).click();
      const rows = await page.evaluate<number[][]>(`(() => {
        const rows = new Map();
        for (const one of document.querySelectorAll('.ir-all .ir-entry')) {
          const { top, height } = one.getBoundingClientRect();
          const row = Math.round(top);
          rows.set(row, [...(rows.get(row) ?? []), Math.round(height)]);
        }
        return [...rows.values()];
      })()`);
      expect(rows.length).toBeGreaterThan(3);
      expect(rows.filter((heights) => new Set(heights).size > 1)).toEqual([]);
      expect(await cutEntries(page)).toEqual([]);
    }
  }
});

/* The place in the address */

const PATH = '/fast-tracks/irenaeus';
const address = (page: Page) => {
  const { pathname, hash } = new URL(page.url());
  return pathname + hash;
};
const historyLength = (page: Page) => page.evaluate<number>('history.length');

/** The address names the chapter, whose heading has the focus and is on the screen. */
async function isAt(page: Page, hash: string, name: RegExp) {
  await expect.poll(() => address(page)).toBe(PATH + hash);
  await expect(heading(page, name)).toBeFocused();
  await expect(heading(page, name).locator('span')).toBeInViewport({ ratio: 1 });
}

test('loading again, Back, and Forward keep the reader’s place', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await signInAs(page, 'guest');
  await page.goto('/fast-tracks');
  await page.goto(PATH);
  await expect(passage(page, '1-8-1')).toBeVisible();

  const ways: [string, RegExp, () => Promise<unknown>][] = [
    ['#III.1', /^Book III, chapter 1 /, () => bookButton(page, 3).click()],
    ['#III.2', /^Book III, chapter 2 /, () => entryAt(page, 2).click()],
    ['#IV.15', /^Book IV, chapter 15 /, () => stop(page, 6).click()],
    ['#IV.16', /^Book IV, chapter 16 /, () => page.getByRole('button', { name: /^On to/ }).click()],
    [
      '#III.3',
      /^Book III, chapter 3 /,
      async () => {
        await searchBox(page).fill('Polycarp');
        await page.getByRole('button', { name: /^III\.3\.4/ }).click();
      },
    ],
  ];
  const visited = [{ hash: '#I.8', name: /^Book I, chapter 8 / }];
  for (const [hash, name, choose] of ways) {
    const length = await historyLength(page);
    await choose();
    await expect.poll(() => address(page)).toBe(PATH + hash);
    expect(await historyLength(page)).toBe(length + 1);
    visited.push({ hash, name });
    await page.reload();
    await isAt(page, hash, name);
    // The list is closed, and the search box is empty again.
    await expect(list(page)).toHaveCount(0);
    await expect(searchBox(page)).toHaveValue('');
  }

  for (let at = visited.length - 2; at >= 0; at--) {
    await page.goBack();
    await isAt(page, visited[at]!.hash, visited[at]!.name);
  }
  for (const { hash, name } of visited.slice(1)) {
    await page.goForward();
    await isAt(page, hash, name);
  }
  for (let i = 1; i < visited.length; i++) await page.goBack();
  await isAt(page, visited[0]!.hash, visited[0]!.name);
  await page.goBack();
  await expect.poll(() => address(page)).toBe('/fast-tracks');
});

const DEEP = [
  ['#III.11', /^Book III, chapter 11 /, '3-11-1'],
  ['#IV.7', /^Book IV, chapter 7 /, '4-7-1'],
  ['#V.36', /^Book V, chapter 36 /, '5-36-1'],
] as const;

for (const size of [DESKTOP, PHONE]) {
  test(`at ${size.width} by ${size.height} an address opens with the bar and heading on screen`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await signInAs(page, 'guest');
    const settled = async (name: RegExp, id: string) => {
      await expect(passage(page, id)).toBeAttached();
      await page.evaluate('document.fonts.ready');
      await barAndHeadingShow(page, name);
    };
    for (const [hash, name, id] of DEEP) {
      await page.goto('/fast-tracks');
      await page.goto(PATH + hash);
      await settled(name, id);
      await page.evaluate('window.scrollTo(0, document.body.scrollHeight)');
      await page.reload();
      await settled(name, id);
      // To another chapter, and Back to this one.
      await bookButton(page, 2).click();
      await expect(passage(page, '2-1-1')).toBeAttached();
      await page.evaluate('window.scrollTo(0, document.body.scrollHeight)');
      await page.goBack();
      await settled(name, id);
    }
  });

  test(`at ${size.width} by ${size.height} an address of a whole book opens at its preface`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await signInAs(page, 'guest');
    await page.goto(`${PATH}#IV`);
    const preface = heading(page, /^Book IV Preface$/);
    const atTop = async () => {
      await expect(passage(page, '4-41-1')).toBeAttached();
      await page.evaluate('document.fonts.ready');
      await expect(preface).toBeFocused();
      await expect(preface).toBeInViewport({ ratio: 0.99 });
      expect(Math.abs(await fromTheTop(preface))).toBeLessThan(20);
    };
    await atTop();
    await page.evaluate('window.scrollTo(0, document.body.scrollHeight)');
    await page.reload();
    await atTop();
  });
}

test('an address fetches its own book only, and one that names nothing is the plain one', async ({
  page,
}) => {
  const asked = watchBooks(page);
  await signInAs(page, 'guest');
  await page.goto(`${PATH}#IV.20`);
  await expect(passage(page, '4-20-1')).toBeAttached();
  await page.waitForLoadState('networkidle');
  expect(asked).toEqual([4]);

  await page.goto('/fast-tracks');
  await page.goto(`${PATH}#II.99`);
  await expect(passage(page, '1-8-1')).toBeAttached();
  await expect.poll(() => address(page)).toBe(PATH);
  await expect(heading(page, /^Who was Irenaeus, and when\?$/)).toBeInViewport();
  expect(await page.evaluate<number>('window.scrollY')).toBe(0);
});

test('an address typed over this one is followed, and Back returns', async ({ page }) => {
  await openIrenaeus(page);
  await page.evaluate("location.hash = '#V.36'");
  await isAt(page, '#V.36', /^Book V, chapter 36 /);
  await page.goBack();
  await expect.poll(() => address(page)).toBe(PATH);
  await expect(passage(page, '1-8-1')).toBeAttached();
});

const NEXT = /^(Choose the next stop in the picture|Back to the picture)$/;
const toPicture = (page: Page) => page.getByRole('button', { name: NEXT });
const toResults = (page: Page) => page.getByRole('button', { name: 'Back to the results' });

/** The marked stop, with its label, is on the screen and inside the picture's own view. */
async function markedStopShows(page: Page, n: number) {
  await expect(stop(page, n)).toBeFocused();
  // Not quite 1: the drawing's sizes are not whole pixels.
  await expect(stop(page, n)).toBeInViewport({ ratio: 0.99 });
  await expect.poll(() => stopInView(page)).toBe(true);
}

for (const size of [DESKTOP, PHONE]) {
  test(`at ${size.width} px the link below a stop's chapter shows the stop in the picture`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openIrenaeus(page);
    for (const n of [1, 5, 9]) {
      await stop(page, n).click();
      await expect(toPicture(page)).toHaveText(
        n === 9 ? 'Back to the picture' : 'Choose the next stop in the picture',
      );
      const length = await historyLength(page);
      await toPicture(page).click();
      await markedStopShows(page, n);
      // Slid away by hand, where the picture slides.
      await page.evaluate(`document.querySelector('.ir-map').scrollLeft = ${n === 9 ? 0 : 5000}`);
      await toPicture(page).click();
      await markedStopShows(page, n);
      expect(await historyLength(page)).toBe(length);
      expect(await scrollsSideways(page)).toBe(false);
    }
  });

  test(`at ${size.width} px "Back to the results" shows the result opened last`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openIrenaeus(page);
    await searchBox(page).fill('church');
    await expect(count(page)).toHaveText(/showing 30$/);
    await page.getByRole('button', { name: 'Show more' }).click();
    const late = page.locator('.ir-found button').nth(44);
    await late.click();
    for (const link of [toResults(page).first(), toResults(page).last()]) {
      await link.click();
      await expect(late).toBeFocused();
      await expect(late).toBeInViewport({ ratio: 1 });
    }
    await expect(page.locator('.ir-found button')).toHaveCount(60);
  });
}

test('both links work by keyboard alone', async ({ page }) => {
  await openIrenaeus(page);
  await searchBox(page).fill('church');
  await expect(count(page)).toHaveText(/showing 30$/);
  await page.getByRole('button', { name: 'Back to chapter 7' }).focus();
  await page.keyboard.press('Tab');
  await expect(toResults(page).last()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.ir-found button').first()).toBeFocused();
  await page.getByRole('button', { name: 'On to chapter 9' }).focus();
  await page.keyboard.press('Tab');
  await expect(toPicture(page)).toBeFocused();
  await page.keyboard.press('Space');
  await markedStopShows(page, 1);
});

test('at 320 px nothing scrolls sideways with a search and both links showing', async ({
  page,
}) => {
  await page.setViewportSize({ width: NARROW_SCREEN.width, height: 800 });
  await openIrenaeus(page);
  await searchBox(page).fill('church');
  await expect(count(page)).toHaveText(/showing 30$/);
  await expect(toResults(page)).toHaveCount(2);
  await expect(toPicture(page)).toBeVisible();
  await page.evaluate('document.fonts.ready');
  expect(await scrollsSideways(page)).toBe(false);
  for (const link of [toPicture(page), toResults(page).first(), toResults(page).last()]) {
    expect((await rectOf(link)).height).toBeGreaterThanOrEqual(44);
  }
  expect(await seriousAccessibilityFaults(page)).toEqual([]);
  await page.getByRole('button', { name: 'Read it all' }).click();
  await expect(page.locator('.ir-whole .ir-chapter')).toHaveCount(32);
  expect(await scrollsSideways(page)).toBe(false);
  expect(await seriousAccessibilityFaults(page)).toEqual([]);
});

/* Reading progress (docs/specs/020-reading-progress) */

const control = (page: Page, name: string) =>
  page.getByRole('checkbox', { name: `I have read ${name}`, exact: true });
/** The whole outlined shape, which is what a finger or mouse chooses. */
const shape = (page: Page) => page.locator('.ir-chapter .ft-check');
const mainCount = (page: Page) => page.locator('.ft-main');
const offer = (page: Page) => page.getByRole('button', { name: /^Continue at/ });

/** The first line of a heading: "Book I, chapter 7" and, once read, "Read". */
const headingLine = (page: Page, name: RegExp) => heading(page, name).locator('span').first();

async function openAs(page: Page, person: 'guest' | 'student', hash = '') {
  await signInAs(page, person);
  await page.goto(PATH + hash);
  await expect(mainCount(page)).toBeVisible();
}

async function checkOff(page: Page) {
  await shape(page).click();
  await expect(shape(page).getByRole('checkbox')).toBeChecked();
}

/** Keeps sections read, and the last chapter, as an earlier visit of the guest would. */
const keepRead = (page: Page, sections: string[], last: string) =>
  page.addInitScript(`
    const at = '2026-12-28T15:00:00.000Z';
    const keys = 'fast-tracks.progress.guest.irenaeus.';
    for (const section of ${JSON.stringify(sections)}) {
      localStorage.setItem(keys + 'read.' + section, JSON.stringify({ v: 1, read: true, at }));
    }
    localStorage.setItem(keys + 'last',
      JSON.stringify({ v: 1, section: ${JSON.stringify(last)}, at }));
  `);

/** The preface and the first chapters of a book. */
const firstSections = (book: number, n: number) =>
  Array.from({ length: n }, (_, c) => `${ROMAN[book - 1]}.${c || 'preface'}`);

/** Marks on the entries that the full list would cut. */
const cutMarks = (page: Page) =>
  page.evaluate<number>(`(() => {
    const list = document.querySelector('.ir-all').getBoundingClientRect();
    return [...document.querySelectorAll('.ir-all .ft-mark')].filter((mark) => {
      const at = mark.getBoundingClientRect();
      // With its white ring, 2 px around it. Those scrolled past the lower edge do not count.
      return at.top - 2 < list.top || at.right + 2 > list.right || at.left < list.left;
    }).length;
  })()`);

/** Marks that lie on the words of an entry. */
const coveredWords = (page: Page) =>
  page.evaluate<string[]>(`[...document.querySelectorAll('li.ir-read')].flatMap((entry) => {
    const mark = entry.querySelector('.ft-mark').getBoundingClientRect();
    return [...entry.querySelectorAll('.ir-entry-top > span, .ir-entry-sub')].filter((words) => {
      const range = document.createRange();
      range.selectNodeContents(words);
      return [...range.getClientRects()].some((at) =>
        Math.min(at.right, mark.right) - Math.max(at.left, mark.left) > 1 &&
        Math.min(at.bottom, mark.bottom) - Math.max(at.top, mark.top) > 1);
    }).map((words) => words.textContent);
  })`);

/** How far below the top of its button each part's count stands. */
const partCountsAt = (page: Page) =>
  page.evaluate<number[]>(`[...document.querySelectorAll('.ir-partbar .ft-part-count')].map(
    (count) => Math.round(count.getBoundingClientRect().y - count.closest('button').getBoundingClientRect().y))`);

test('checks stay over a reload, lead back, and are shown to their owner alone', async ({
  page,
  context,
}) => {
  await page.setViewportSize(DESKTOP);
  await openAs(page, 'guest');
  await expect(mainCount(page)).toHaveText('0 of 9 stops read');
  await stop(page, 4).click();
  await checkOff(page);
  await entryAt(page, 2).click();
  await checkOff(page);
  await expect(mainCount(page)).toHaveText('1 of 9 stops read');

  await page.reload();
  await expect(mainCount(page)).toHaveText('1 of 9 stops read');
  await expect(control(page, 'chapter 2')).toBeChecked();
  await expect(row(page).locator('.ft-mark')).toHaveCount(2);
  await expect(page.locator('.ft-stop-marks circle')).toHaveCount(1);
  await listButton(page).click();
  await expect(list(page).locator('.ft-mark')).toHaveCount(2);
  expect(await cutMarks(page)).toBe(0);
  expect(await coveredWords(page)).toEqual([]);
  await page.setViewportSize(PHONE);
  await expect(list(page).locator('.ft-mark')).toHaveCount(2);
  await expect(box(page).locator('.ft-mark')).toBeVisible();
  expect(await cutMarks(page)).toBe(0);
  expect(await coveredWords(page)).toEqual([]);

  await page.setViewportSize(DESKTOP);
  await page.goto(PATH);
  await expect(page.getByText('Neither Scripture nor tradition. 1 of 9 stops read.')).toBeVisible();
  await page.getByRole('button', { name: 'Continue at Book III, chapter 2' }).click();
  await expect.poll(() => address(page)).toBe(`${PATH}#III.2`);
  await expect(heading(page, /^Book III, chapter 2 Read /)).toBeFocused();
  await expect(offer(page)).toHaveCount(0);
  await page.close();

  const other = await context.newPage();
  await openAs(other, 'student');
  await expect(mainCount(other)).toHaveText('0 of 9 stops read');
  await expect(other.locator('.ft-mark, .ft-stop-marks circle')).toHaveCount(0);
  await expect(offer(other)).toHaveCount(0);
  await other.close();

  const back = await context.newPage();
  await openAs(back, 'guest');
  await expect(mainCount(back)).toHaveText('1 of 9 stops read');
  await expect(back.getByRole('button', { name: 'Continue at Book III, chapter 2' })).toBeVisible();
});

test('a preface is checked and undone by keyboard alone, and the focus stays', async ({ page }) => {
  await openAs(page, 'guest', '#III.preface');
  const found = control(page, 'the preface');
  await found.focus();
  await page.keyboard.press('Space');
  await expect(found).toBeChecked();
  await expect(found).toBeFocused();
  await expect(page.locator('[aria-live="polite"]')).toHaveText('1 of 26 read in Book III');
  await page.keyboard.press('Space');
  await expect(found).not.toBeChecked();
  await expect(found).toBeFocused();
  await expect(shape(page)).toHaveCSS('outline-style', 'solid');
  expect((await rectOf(shape(page))).height).toBeGreaterThanOrEqual(44);
  // Past Back to On.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(heading(page, /^Book III, chapter 1 /)).toBeFocused();
});

for (const size of [DESKTOP, PHONE]) {
  test(`at ${size.width} px the bar and a read heading are both on the screen`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await keepRead(page, ['I.7', 'IV.7'], 'I.7');
    await signInAs(page, 'guest');
    for (const [hash, name] of [
      ['#I.7', /^Book I, chapter 7 Read /],
      ['#IV.7', /^Book IV, chapter 7 Read /],
    ] as const) {
      await page.goto('/fast-tracks');
      await page.goto(PATH + hash);
      await expect(page.locator('.ir-v').first()).toBeAttached();
      await page.evaluate('document.fonts.ready');
      await expect(heading(page, name)).toBeFocused();
      await expect(bar(page)).toBeInViewport({ ratio: 0.99 });
      await expect(headingLine(page, name)).toBeInViewport({ ratio: 1 });
      // "Read" is on the line of "Book IV, chapter 7".
      expect((await rectOf(headingLine(page, name))).height).toBeLessThan(40);
      if (size === PHONE) await box(page).click();
      else await listButton(page).click();
      await expect(present(page)).toBeVisible();
      expect(await cutMarks(page)).toBe(0);
      expect(await coveredWords(page)).toEqual([]);
      expect(await seriousAccessibilityFaults(page)).toEqual([]);
      await page.keyboard.press('Escape');
    }
    await page.getByRole('button', { name: 'Read it all' }).click();
    await expect(page.locator('.ir-whole .ir-chapter')).toHaveCount(42);
    await expect(page.locator('.ir-whole .ft-read')).toHaveCount(1);
    expect(await seriousAccessibilityFaults(page)).toEqual([]);
  });
}

test('at 320 px the marks, counts, and offer scroll nothing sideways, and cut nothing', async ({
  page,
}) => {
  await page.setViewportSize(NARROW_SCREEN);
  // All of Book I, and III.1, the fourth stop.
  await keepRead(page, [...firstSections(1, 32), 'III.preface', 'III.1'], 'III.1');
  await openAs(page, 'guest');
  await page.evaluate('document.fonts.ready');
  await expect(offer(page)).toBeVisible();
  await expect(bookButton(page, 1)).toContainText('All read');
  await expect(bookButton(page, 3)).toContainText('2 of 26 read');
  expect(await scrollsSideways(page)).toBe(false);
  await bookButton(page, 3).click();
  await expect(passage(page, '3-1-1')).toBeAttached();
  await expect(toPicture(page)).toBeVisible();
  await searchBox(page).fill('church');
  await expect(toResults(page)).toHaveCount(2);
  await box(page).click();
  await expect(present(page)).toContainText('Stop 4');
  await expect(list(page).locator('.ft-mark')).toHaveCount(2);
  expect(await scrollsSideways(page)).toBe(false);
  expect(await cutEntries(page)).toEqual([]);
  expect(await cutMarks(page)).toBe(0);
  expect(await coveredWords(page)).toEqual([]);
  expect(await seriousAccessibilityFaults(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Read it all' }).click();
  await expect(page.locator('.ir-whole .ir-chapter')).toHaveCount(26);
  expect(await scrollsSideways(page)).toBe(false);
  expect(await seriousAccessibilityFaults(page)).toEqual([]);
});

/** Where each book button's name begins on the screen. */
const bookNamesAt = (page: Page) =>
  page.evaluate<number[]>(`[...document.querySelectorAll('.ir-partbar button')].map((button) => {
    const range = document.createRange();
    range.selectNodeContents(button);
    return Math.round(range.getClientRects()[0].y);
  })`);

for (const width of [PHONE.width, NARROW_SCREEN.width]) {
  test(`at ${width} px the names and counts on the book buttons line up`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    // All read, two figures, one figure, and Book IV beside Book III with none.
    await keepRead(page, [...firstSections(1, 32), ...firstSections(2, 12), 'III.1'], 'III.1');
    await openAs(page, 'guest');
    await page.evaluate('document.fonts.ready');
    await expect(page.locator('.ir-partbar .ft-part-count')).toHaveCount(3);
    expect(new Set(await partCountsAt(page)).size).toBe(1);
    const [one, two, three, four] = await bookNamesAt(page);
    expect(two).toBe(one);
    expect(four).toBe(three);
    expect(await scrollsSideways(page)).toBe(false);
  });
}

test('using the checks sends nothing that holds progress', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => {
    const { pathname, search } = new URL(request.url());
    // The site's own files and pages, its settings, and the account.
    const expected =
      request.method() === 'GET' &&
      request.postData() === null &&
      search === '' &&
      (/^\/(assets\/|fast-tracks\/irenaeus$|config\.json$|api\/me$)/.test(pathname) ||
        pathname === '/favicon.ico');
    if (!expected) asked.push(`${request.method()} ${pathname}${search}`);
  });
  await openAs(page, 'guest');
  await expect(passage(page, '1-8-1')).toBeVisible();
  await checkOff(page);
  await page.getByRole('button', { name: 'On to chapter 9' }).click();
  await checkOff(page);
  await shape(page).click();
  await page.goto(PATH);
  await offer(page).click();
  await page.getByRole('button', { name: 'Read it all' }).click();
  await shape(page).nth(2).click();
  await expect(mainCount(page)).toHaveText('1 of 9 stops read');
  expect(asked).toEqual([]);
});
