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

// The bars of the parts share their look with the bar of a section (docs/specs/023-account-and-
// navigation, plan D10). These are the values the site had before that: nothing here may change.
const INK = 'rgb(31, 26, 23)';
const DEEP_FLAME = 'rgb(179, 58, 6)';
const WHITE = 'rgb(255, 255, 255)';
const LIGHT_FLAME = 'rgb(255, 154, 60)';
const DIVIDER = `1px solid rgb(75, 66, 60)`;
const NO_DIVIDER = `0px none ${WHITE}`;

/** For each block of a bar: its place in the row, and what differs from block to block. */
const BARS = [
  {
    name: 'Irenaeus',
    path: '/fast-tracks/irenaeus',
    bar: '.ir-partbar',
    sizes: {
      390: ['195x68', '195x68', '195x68', '195x68', '390x68'],
      1280: ['256x68', '256x68', '256x68', '256x68', '256x68'],
    },
    dividers: {
      390: [DIVIDER, DIVIDER, DIVIDER, DIVIDER, DIVIDER],
      1280: [DIVIDER, DIVIDER, DIVIDER, DIVIDER, DIVIDER],
    },
  },
  {
    name: 'the Didache',
    path: '/fast-tracks/didache',
    bar: '.partbar',
    sizes: {
      390: ['195x68', '195x68', '195x85', '195x85'],
      1280: ['320x68', '320x68', '320x68', '320x68'],
    },
    // The first block of a line has no divider.
    dividers: {
      390: [NO_DIVIDER, DIVIDER, NO_DIVIDER, DIVIDER],
      1280: [NO_DIVIDER, DIVIDER, DIVIDER, DIVIDER],
    },
  },
] as const;

/** What a block looks like. A block with no color of its own shows the one behind it. */
const LOOK = `(blocks) => blocks.map((block) => {
  const style = getComputedStyle(block);
  const small = getComputedStyle(block.querySelector('small'));
  const size = block.getBoundingClientRect();
  let behind = block;
  while (getComputedStyle(behind).backgroundColor === 'rgba(0, 0, 0, 0)') behind = behind.parentElement;
  return {
    chosen: block.getAttribute('aria-pressed'),
    background: getComputedStyle(behind).backgroundColor,
    color: style.color,
    font: style.fontFamily + ', ' + style.fontSize + '/' + style.lineHeight + ' ' + style.fontWeight,
    padding: style.padding,
    divider: style.borderLeftWidth + ' ' + style.borderLeftStyle + ' ' + style.borderLeftColor,
    underline: style.textDecorationLine,
    align: style.textAlign,
    size: Math.round(size.width) + 'x' + Math.round(size.height),
    small: small.color + ' ' + small.fontSize,
  };
})`;

for (const { name, path, bar, sizes, dividers } of BARS) {
  for (const width of [390, 1280] as const) {
    test(`the bar of parts of ${name} looks as it did at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await signInAs(page, 'guest');
      await page.goto(path);
      const blocks = page.locator(`${bar} button`);
      await expect(blocks.first()).toHaveAttribute('aria-pressed', 'true');
      await page.evaluate('document.fonts.ready');
      const expected = sizes[width].map((size, i) => ({
        chosen: String(i === 0),
        background: i === 0 ? DEEP_FLAME : INK,
        color: WHITE,
        font: '"Montserrat Variable", "Segoe UI", sans-serif, 17px/21.25px 800',
        padding: '12px',
        divider: dividers[width][i],
        underline: 'none',
        align: 'left',
        size,
        small: `${i === 0 ? WHITE : LIGHT_FLAME} 15px`,
      }));
      const look = `(${LOOK})([...document.querySelectorAll('${bar} button')])`;
      await expect.poll(() => page.evaluate(look)).toEqual(expected);
    });
  }
}
