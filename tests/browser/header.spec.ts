// The header that stays, its menu, and the footer (docs/specs/022-header-and-footer,
// docs/design/header-and-footer.md). What only a real browser can show: sizes, places on the
// screen, and the keyboard.
import type { Locator, Page } from '@playwright/test';
import { accountButton, openAccount } from '../e2e/account-panel.ts';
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
const panel = (page: Page) => header(page).getByRole('group', { name: 'Your account' });
const toAccount = (page: Page) => panel(page).getByRole('link', { name: 'Your account' });
const signOut = (page: Page) => panel(page).getByRole('button', { name: 'Sign out' });
const close = (page: Page) => panel(page).getByRole('button', { name: 'Close' });

/** The panel's two ways on are both seen at once. It is closed again afterwards. */
async function expectTheWayOut(page: Page, at?: string) {
  await openAccount(page);
  await expect(toAccount(page), at).toBeInViewport({ ratio: 1 });
  await expect(signOut(page), at).toBeInViewport({ ratio: 1 });
  expect(await scrollsSideways(page), at).toBe(false);
  await close(page).click();
  await expect(panel(page), at).toHaveCount(0);
}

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

  // On past the last link.
  await menu(page).press('Enter');
  await links(page).last().focus();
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
  await links(page).filter({ hasText: 'Courses' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Courses' })).toBeVisible();
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');

  // The present page: nothing loads, and the focus goes to "Menu".
  await menu(page).click();
  await links(page).filter({ hasText: 'Courses' }).click();
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(menu(page)).toBeFocused();

  await menu(page).click();
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible();
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');
  await menu(page).click();
  await page.goForward();
  await expect(page.getByRole('heading', { level: 1, name: 'Courses' })).toBeVisible();
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');
});

test('a wider window has the row in place of the open menu', async ({ page }) => {
  await openPrivacy(page);
  await menu(page).click();
  await page.setViewportSize(DESKTOP);
  await expect(menu(page)).toHaveCount(0);
  await expect(links(page)).toHaveText(['Fast Tracks', 'Courses']);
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
  guest: ['Home', 'Fast Tracks'],
  student: ['Home', 'Fast Tracks', 'Courses'],
  teacher: ['Home', 'Fast Tracks', 'Courses', 'Teach'],
  administrator: ['Home', 'Fast Tracks', 'Courses', 'Teach', 'Admin', 'Support'],
  support: ['Home', 'Fast Tracks', 'Courses', 'Admin', 'Support'],
} as const;

for (const [who, names] of Object.entries(MENUS)) {
  test(`the ${who}’s header has their pages, in the menu and in the row`, async ({ page }) => {
    await signInAs(page, who as keyof typeof MENUS);
    for (const size of [NARROW_SCREEN, ON_ITS_SIDE, PHONE]) {
      await page.setViewportSize(size);
      await page.goto('/privacy', { waitUntil: 'networkidle' });
      await menu(page).click();
      await expect(links(page)).toHaveText([...names]);
      // Every link can be reached.
      for (const link of await links(page).all()) {
        await link.scrollIntoViewIfNeeded();
        await expect(link).toBeInViewport({ ratio: 0.99 });
        expect((await rect(link)).height).toBeGreaterThanOrEqual(44);
      }
      expect(await scrollsSideways(page)).toBe(false);
      expect(await seriousAccessibilityFaults(page)).toEqual([]);
      // "Sign out" is seen as soon as the panel is open. The menu closes for it.
      await expectTheWayOut(page);
      await expect(links(page)).toHaveCount(0);
    }

    for (const width of [1024, DESKTOP.width]) {
      await page.setViewportSize({ width, height: DESKTOP.height });
      // In the row, the school's name leads home.
      await expect(links(page)).toHaveText(names.slice(1));
      await expectTheWayOut(page);
      await expect(accountButton(page)).toHaveAccessibleName('Your account, TP');
      // One row: nothing has wrapped under anything else.
      expect((await rect(header(page))).height).toBe(64);
      expect(await scrollsSideways(page)).toBe(false);
    }
  });
}

test('someone who is waiting has no menu, and the round button with the way out', async ({
  page,
}) => {
  await signInAs(page, 'waiting');
  for (const size of [NARROW_SCREEN, ON_ITS_SIDE, PHONE, { width: 1024, height: 800 }, DESKTOP]) {
    await page.setViewportSize(size);
    await page.goto('/privacy', { waitUntil: 'networkidle' });
    await expect(accountButton(page)).toBeVisible();
    await expect(header(page).getByRole('button')).toHaveCount(1);
    await expect(links(page)).toHaveCount(0);
    expect((await rect(header(page))).height).toBe(size.width < 1024 ? 56 : 64);
    expect(await seriousAccessibilityFaults(page)).toEqual([]);
    await expectTheWayOut(page);
  }
});

test('the panel opens and closes without moving a scrolled page or asking for anything', async ({
  page,
}) => {
  await openPrivacy(page);
  await page.evaluate('window.scrollTo(0, 500)');
  const before = await scrolled(page);
  expect(before).toBeGreaterThan(0);
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));

  await accountButton(page).click();
  await expect(accountButton(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(accountButton(page)).toBeFocused();
  await expect(panel(page)).toContainText('Test Person');
  expect(await scrolled(page)).toBe(before);

  await accountButton(page).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(accountButton(page)).toBeFocused();
  expect(await scrolled(page)).toBe(before);
  expect(requests).toEqual([]);
});

test('the panel closes with Escape, Close, and by the keyboard passing its ends', async ({
  page,
}) => {
  await openPrivacy(page);
  await accountButton(page).press('Enter');
  await page.keyboard.press('Tab');
  await expect(close(page)).toBeFocused();
  // The circle with its pencil, for an approved person.
  await page.keyboard.press('Tab');
  await expect(panel(page).getByRole('link', { name: /^Change your picture/ })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(toAccount(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(signOut(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await expect(accountButton(page)).toBeFocused();

  await accountButton(page).press('Enter');
  await close(page).press('Enter');
  await expect(panel(page)).toHaveCount(0);
  await expect(accountButton(page)).toBeFocused();

  // On past "Sign out".
  await accountButton(page).press('Enter');
  await signOut(page).focus();
  await page.keyboard.press('Tab');
  await expect(accountButton(page)).toHaveAttribute('aria-expanded', 'false');

  // Back past the button.
  await accountButton(page).press('Enter');
  await expect(accountButton(page)).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Shift+Tab');
  await expect(menu(page)).toBeFocused();
  await expect(accountButton(page)).toHaveAttribute('aria-expanded', 'false');
});

test('Escape closes the panel and leaves an open note', async ({ page }) => {
  await signInAs(page, 'student');
  await page.goto('/fast-tracks/didache', { waitUntil: 'networkidle' });
  await page
    .getByRole('button', { name: /^Note / })
    .first()
    .click();
  const note = page.getByRole('dialog');
  await expect(note.getByRole('heading')).toBeFocused();

  // By the keyboard: a press outside the note would close it by itself.
  await accountButton(page).press('Enter');
  await expect(accountButton(page)).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await expect(accountButton(page)).toBeFocused();
  await expect(note).toBeVisible();
});

test('a press outside closes the panel and does what was pressed', async ({ page }) => {
  await openPrivacy(page);
  await openAccount(page);
  // Beside the panel, where the page shows.
  await page.mouse.click(5, PHONE.height - 5);
  await expect(accountButton(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(accountButton(page)).not.toBeFocused();

  // Wider than a phone, so that the panel does not cover the school's name.
  await page.setViewportSize(DESKTOP);
  await openAccount(page);
  await header(page).locator('.site-mark').click();
  await expect(page).toHaveURL(/\/$/);
  await expect(accountButton(page)).toHaveAttribute('aria-expanded', 'false');
});

test('"Your account", Back, and Forward close the panel', async ({ page }) => {
  await openPrivacy(page);
  await openAccount(page);
  await toAccount(page).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Your account' })).toBeVisible();
  await expect(panel(page)).toHaveCount(0);

  // The present page: nothing loads, and the focus goes to the button.
  await openAccount(page);
  await toAccount(page).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(accountButton(page)).toBeFocused();

  await openAccount(page);
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
  await openAccount(page);
  await page.goForward();
  await expect(page.getByRole('heading', { level: 1, name: 'Your account' })).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
});

test('the menu and the panel are never both open', async ({ page }) => {
  // Low, so that the panel would be over nothing that is pressed.
  await openPrivacy(page);
  await menu(page).click();
  await openAccount(page);
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(accountButton(page)).toHaveAttribute('aria-expanded', 'true');
  await menu(page).click();
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(accountButton(page)).toHaveAttribute('aria-expanded', 'false');

  // And by the keyboard.
  await accountButton(page).press('Enter');
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'false');
  await menu(page).press('Enter');
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(accountButton(page)).toHaveAttribute('aria-expanded', 'false');
});

/** Answers "who am I" as the test server does, with these things changed. */
async function answerMe(page: Page, change: object) {
  await page.route('**/api/me', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...((await response.json()) as object), ...change } });
  });
}

// A session that ends soon: the page sets a timer for its end.
const inAnHour = () => new Date(Date.now() + 3_600_000).toISOString();
const LONG_NAME =
  'Maximiliana-Alexandrina Featherstonehaugh-Worthingtonsmythe of Somewhere Far Away';

for (const [what, change, shown] of [
  ['no name', { name: null }, 'No name yet'],
  ['a long name', { name: LONG_NAME }, LONG_NAME],
  [
    'a view as a role',
    {
      session: {
        userId: '019a0000-0000-4000-8000-000000000009',
        name: null,
        role: 'student',
        expiresAt: inAnHour(),
      },
    },
    'Student role',
  ],
] as const) {
  test(`with ${what}, nothing is cut off and both buttons are in sight`, async ({ page }) => {
    await answerMe(page, change);
    await signInAs(page, 'student');
    for (const size of [NARROW_SCREEN, { width: 740, height: 360 }, PHONE, DESKTOP]) {
      const at = `${size.width}`;
      await page.setViewportSize(size);
      await page.goto('/privacy', { waitUntil: 'networkidle' });
      expect(await seriousAccessibilityFaults(page), at).toEqual([]);
      await openAccount(page);
      await expect(panel(page), at).toContainText(shown);
      expect(await seriousAccessibilityFaults(page), at).toEqual([]);
      const box = await rect(panel(page));
      expect(box.x, at).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, at).toBeLessThanOrEqual(size.width);
      await openAccount(page);
      await expectTheWayOut(page, at);
    }
  });
}

test('"Sign out" in a view as a role signs out', async ({ context, page }) => {
  await context.route('https://sign-in.example/**', (route) => route.fulfill({ body: 'Gone.' }));
  await answerMe(page, {
    session: {
      userId: '019a0000-0000-4000-8000-000000000009',
      name: null,
      role: 'student',
      expiresAt: inAnHour(),
    },
  });
  await signInAs(page, 'student');
  await page.goto('/privacy', { waitUntil: 'networkidle' });
  await openAccount(page);
  await expect(panel(page)).toContainText('Sign out signs you out.');
  await signOut(page).click();
  await page.waitForURL('https://sign-in.example/logout?**');
});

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
      expect(await scrollsSideways(page), at).toBe(false);
      // The header may wrap here, and the panel then goes on down the page: "Sign out" is
      // seen at once, and both can be brought wholly into sight.
      await openAccount(page);
      await expect(signOut(page), at).toBeInViewport();
      for (const way of [toAccount(page), signOut(page)]) {
        await way.scrollIntoViewIfNeeded();
        await expect(way, at).toBeInViewport({ ratio: 0.99 });
      }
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
