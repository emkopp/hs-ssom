// The Didache in a real browser, under the site's real security rules
// (docs/specs/016-fast-tracks FR-021, FR-022, SC-006, SC-007).
import type { BrowserContext, Page } from '@playwright/test';
import { NARROW_SCREEN, scrollsSideways, seriousAccessibilityFaults } from '../e2e/brand-checks.ts';
import { expect, signInAs, test } from './site.ts';

const stop = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const heading = (page: Page, name: string | RegExp) =>
  page.getByRole('heading', { level: 2, name });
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

// The text size set in the browser, which also moves the widths that the style file counts in "em".
for (const width of [NARROW_SCREEN.width, 390]) {
  for (const text of [16, 32]) {
    test(`at ${width} px with text at ${text} px nothing scrolls sideways`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      const browser = await page.context().newCDPSession(page);
      await browser.send('Page.enable');
      await browser.send('Page.setFontSizes', { fontSizes: { standard: text } });
      await openDidache(page);
      await page.evaluate('document.fonts.ready');
      expect(await page.evaluate('getComputedStyle(document.documentElement).fontSize')).toBe(
        `${text}px`,
      );
      expect(await scrollsSideways(page)).toBe(false);
      await page.getByRole('searchbox').fill('the');
      await page.getByRole('button', { name: 'Read it all' }).click();
      expect(await scrollsSideways(page)).toBe(false);
    });
  }
}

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

/* The chapter bar */

const DESKTOP = { width: 1240, height: 860 };
const PHONE = { width: 390, height: 800 };
/** The first and last chapter of each part, and its name. */
const PARTS = [
  ['How to live', 1, 6],
  ['How to worship', 7, 10],
  ['How to be a church', 11, 15],
  ['How it ends', 16, 16],
] as const;

const bar = (page: Page) => page.locator('#dd-chapters');
const box = (page: Page) => page.locator('.dd-box');
const entries = (page: Page) => page.locator('.dd-entry');
const present = (page: Page) => page.locator('.dd-entry[aria-current="true"]');
const partButton = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name}`) });

/** The chapter bar, whole, and the first line of the focused heading are both on the screen. */
async function barAndHeadingShow(page: Page, chapter: number) {
  const found = heading(page, new RegExp(`^Chapter ${chapter} `));
  await expect(found).toBeFocused();
  // Not quite 1: the page scrolls by whole pixels, and the bar may begin within one.
  await expect(bar(page)).toBeInViewport({ ratio: 0.99 });
  await expect(found.locator('span')).toBeInViewport({ ratio: 1 });
}

/** Entries whose words are wider or taller than the entry. */
const cutEntries = (page: Page) =>
  page.evaluate<string[]>(`[...document.querySelectorAll('.dd-entry')]
    .filter((one) => one.scrollWidth > one.clientWidth || one.scrollHeight > one.clientHeight)
    .map((one) => one.textContent)`);

for (const size of [DESKTOP, { width: 1024, height: 800 }]) {
  test(`at ${size.width} px each part's chapters are in one row, by keyboard too`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openDidache(page);
    await page.evaluate('document.fonts.ready');
    await expect(box(page)).toBeHidden();
    for (const [name, from, to] of PARTS) {
      await partButton(page, name).click();
      await barAndHeadingShow(page, from);
      await expect(entries(page)).toHaveCount(to - from + 1);
      for (const entry of await entries(page).all()) await expect(entry).toBeVisible();
      const tops = await entries(page).evaluateAll((all) =>
        all.map((one) => one.getBoundingClientRect().top),
      );
      expect(new Set(tops).size).toBe(1);
      expect(await cutEntries(page)).toEqual([]);
    }
    await partButton(page, 'How to live').click();
    await entries(page).nth(4).focus();
    await page.keyboard.press('Enter');
    await barAndHeadingShow(page, 5);
    await expect(present(page)).toContainText('The way of death');
  });
}

for (const width of [PHONE.width, NARROW_SCREEN.width]) {
  test.describe(`by touch at ${width} px`, () => {
    test.use({ hasTouch: true, isMobile: true, viewport: { width, height: 800 } });

    test('the box opens the list, a chapter opens, and nothing is cut off', async ({ page }) => {
      await openDidache(page);
      await page.evaluate('document.fonts.ready');
      for (const [name, from, to] of PARTS) {
        await partButton(page, name).tap();
        await barAndHeadingShow(page, from);
        await expect(entries(page).first()).toBeHidden();
        await box(page).tap();
        await expect(present(page)).toBeFocused();
        await expect(present(page)).toBeInViewport();
        await expect(entries(page)).toHaveCount(to - from + 1);
        expect(await scrollsSideways(page)).toBe(false);
        expect(await cutEntries(page)).toEqual([]);
        await entries(page).last().tap();
        await barAndHeadingShow(page, to);
        await expect(entries(page).first()).toBeHidden();
        await expect(box(page)).toContainText(`Chapter ${to}`);
      }
    });
  });
}

test('on a phone the list closes by keyboard, and the box has the focus again', async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await openDidache(page);
  await box(page).focus();
  await page.keyboard.press('Enter');
  await expect(present(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(box(page)).toBeFocused();
  await expect(entries(page).first()).toBeHidden();
  await page.keyboard.press('Space');
  await expect(present(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(heading(page, /^Chapter 2 /)).toBeFocused();
});

for (const size of [DESKTOP, PHONE]) {
  test(`at ${size.width} px the chapter bar has no serious accessibility fault`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openDidache(page);
    if (size === PHONE) await box(page).click();
    await expect(entries(page).first()).toBeVisible();
    expect(await seriousAccessibilityFaults(page)).toEqual([]);
  });
}

/* Reading progress (docs/specs/020-reading-progress) */

const control = (page: Page, chapter: number) =>
  page.getByRole('checkbox', { name: `I have read chapter ${chapter}`, exact: true });
/** The whole outlined shape, which is what a finger or mouse chooses. */
const shape = (page: Page, chapter: number) =>
  page.locator(`#ch-${chapter}-title ~ .ft-row .ft-check`);
const mainCount = (page: Page) => page.locator('.ft-main');
const offer = (page: Page) => page.getByRole('button', { name: /^Continue at/ });

/** Opens a chapter by its stop and checks it off. */
async function checkOff(page: Page, chapter: number) {
  await page.getByRole('button', { name: new RegExp(`^Chapter ${chapter}: `) }).click();
  await shape(page, chapter).click();
  await expect(control(page, chapter)).toBeChecked();
}

async function openAs(page: Page, person: 'guest' | 'student') {
  await signInAs(page, person);
  await page.goto('/fast-tracks/didache');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('The Didache');
  await expect(mainCount(page)).toBeVisible();
}

test('checks stay over a reload, lead back, and are shown to their owner alone', async ({
  page,
  context,
}) => {
  await openAs(page, 'guest');
  await expect(mainCount(page)).toHaveText('0 of 16 chapters read');
  for (const chapter of [2, 5, 9]) await checkOff(page, chapter);
  await expect(mainCount(page)).toHaveText('3 of 16 chapters read');

  await page.reload();
  await expect(mainCount(page)).toHaveText('3 of 16 chapters read');
  await expect(page.locator('.ft-stop-marks circle')).toHaveCount(3);
  await expect(page.getByText('The Thanksgiving. 3 of 16 chapters read.')).toBeVisible();
  await page.getByRole('button', { name: 'Continue at chapter 9' }).click();
  await expect(heading(page, 'Chapter 9 Read The Thanksgiving')).toBeFocused();
  await expect(control(page, 9)).toBeChecked();
  await expect(offer(page)).toHaveCount(0);
  await page.close();

  const other = await context.newPage();
  await openAs(other, 'student');
  await expect(mainCount(other)).toHaveText('0 of 16 chapters read');
  await expect(other.locator('.ft-mark, .ft-stop-marks circle')).toHaveCount(0);
  await expect(offer(other)).toHaveCount(0);
  await other.close();

  const back = await context.newPage();
  await openAs(back, 'guest');
  await expect(mainCount(back)).toHaveText('3 of 16 chapters read');
  await expect(back.getByRole('button', { name: 'Continue at chapter 9' })).toBeVisible();
});

test('a chapter is checked and undone by keyboard alone, and the focus stays', async ({ page }) => {
  await openDidache(page);
  await control(page, 1).focus();
  await page.keyboard.press('Space');
  await expect(control(page, 1)).toBeChecked();
  await expect(control(page, 1)).toBeFocused();
  await expect(mainCount(page)).toHaveText('1 of 16 chapters read');
  await expect(page.locator('[aria-live="polite"]')).toHaveText('1 of 16 chapters read');
  await page.keyboard.press('Space');
  await expect(control(page, 1)).not.toBeChecked();
  await expect(control(page, 1)).toBeFocused();
  // The outline is around the whole shape.
  await expect(shape(page, 1)).toHaveCSS('outline-style', 'solid');
  expect((await shape(page, 1).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(heading(page, /^Chapter 2 /)).toBeFocused();
});

/** Marks on the entries that the list they are in would cut. */
const cutMarks = (page: Page) =>
  page.evaluate<number>(`(() => {
    const list = document.querySelector('.dd-entries').getBoundingClientRect();
    return [...document.querySelectorAll('.dd-entries .ft-mark')].filter((mark) => {
      const at = mark.getBoundingClientRect();
      // With its white ring, 2 px around it.
      return at.top - 2 < list.top || at.right + 2 > list.right || at.left < list.left;
    }).length;
  })()`);

/** Keeps the first part read, and chapter 9 the last one, as an earlier visit would. */
const keepFirstPart = (page: Page) =>
  page.addInitScript(`
    const at = '2026-12-28T15:00:00.000Z';
    for (let c = 1; c <= 6; c += 1) {
      localStorage.setItem('fast-tracks.progress.guest.didache.read.' + c,
        JSON.stringify({ v: 1, read: true, at }));
    }
    localStorage.setItem('fast-tracks.progress.guest.didache.last',
      JSON.stringify({ v: 1, section: '9', at }));
  `);

test('at 320 px the marks, counts, and offer scroll nothing sideways, and cut nothing', async ({
  page,
}) => {
  await page.setViewportSize(NARROW_SCREEN);
  await keepFirstPart(page);
  await openAs(page, 'guest');
  await page.evaluate('document.fonts.ready');
  await expect(offer(page)).toBeVisible();
  await expect(partButton(page, 'How to live')).toContainText('All read');
  await box(page).click();
  await expect(entries(page).first()).toBeVisible();
  await expect(page.locator('.dd-entries .ft-mark')).toHaveCount(6);
  expect(await scrollsSideways(page)).toBe(false);
  expect(await cutEntries(page)).toEqual([]);
  expect(await cutMarks(page)).toBe(0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Read it all' }).click();
  expect(await scrollsSideways(page)).toBe(false);
});

for (const size of [DESKTOP, PHONE]) {
  test(`at ${size.width} px the bar and a read heading are both on the screen`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openDidache(page);
    await page.evaluate('document.fonts.ready');
    await checkOff(page, 5);
    await checkOff(page, 3);
    await page.getByRole('button', { name: /^Chapter 5: / }).click();
    const found = heading(page, /^Chapter 5 Read /);
    await expect(found).toBeFocused();
    await expect(bar(page)).toBeInViewport({ ratio: 0.99 });
    const line = found.locator('span').first();
    await expect(line).toBeInViewport({ ratio: 1 });
    // "Read" is on the line of "Chapter 5".
    expect((await line.boundingBox())!.height).toBeLessThan(40);
    if (size === PHONE) await box(page).click();
    await expect(present(page)).toBeVisible();
    expect(await cutMarks(page)).toBe(0);
    expect(await seriousAccessibilityFaults(page)).toEqual([]);
    if (size === PHONE) await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Read it all' }).click();
    expect(await seriousAccessibilityFaults(page)).toEqual([]);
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
      (/^\/(assets\/|fast-tracks\/didache$|config\.json$|api\/me$)/.test(pathname) ||
        pathname === '/favicon.ico');
    if (!expected) asked.push(`${request.method()} ${pathname}${search}`);
  });
  await openDidache(page);
  await checkOff(page, 3);
  await checkOff(page, 4);
  await shape(page, 4).click();
  await page.reload();
  await offer(page).click();
  await page.getByRole('button', { name: 'Read it all' }).click();
  await shape(page, 8).click();
  await expect(mainCount(page)).toHaveText('2 of 16 chapters read');
  expect(asked).toEqual([]);
});

test('on a phone the counts on the part buttons line up', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openAs(page, 'guest');
  // Only the first count is short enough to fit beside its chapters.
  await checkOff(page, 1);
  await checkOff(page, 7);
  const counts = page.locator('.ft-part-count');
  await expect(counts).toHaveText(['1 of 6 read', '1 of 4 read']);
  const [first, second] = [await counts.nth(0).boundingBox(), await counts.nth(1).boundingBox()];
  expect(first!.y).toBeCloseTo(second!.y, 0);
});
