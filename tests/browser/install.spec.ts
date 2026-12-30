// Installing the site on a phone (docs/specs/021-installable-app): what a browser reads to do
// it, and what was added to the pages for it, under the site's real security rules. A test
// browser cannot be an installed app, so the owner tries that on real phones.
import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { NARROW_SCREEN, scrollsSideways } from '../e2e/brand-checks.ts';
import { CLASS, TEXT_ID, WEEK_ONE, YEAR } from './data.ts';
import { expect, signInAs, test } from './site.ts';

/** The least height of a thing to tap (FR-025). */
const TAP = 44;

const height = async (target: Locator) => (await target.boundingBox())?.height ?? 0;

/** No sideways scrolling, every button tall enough to tap, and nothing that "axe" finds. */
async function expectUsable(page: Page) {
  expect(await scrollsSideways(page)).toBe(false);
  const buttons = await page.getByRole('button').all();
  expect(buttons.length).toBeGreaterThan(0);
  for (const button of buttons) expect(await height(button)).toBeGreaterThanOrEqual(TAP);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);
}

test('the browser finds the manifest, without errors, and may load every icon', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  const devtools = await page.context().newCDPSession(page);
  const manifest = await devtools.send('Page.getAppManifest');
  expect(new URL(manifest.url).pathname).toBe('/manifest.webmanifest');
  expect(manifest.errors).toEqual([]);

  const { icons } = JSON.parse(manifest.data ?? '') as { icons: { src: string }[] };
  const forIphone = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  const addresses = [...icons.map(({ src }) => src), forIphone];
  // Text, so that the type check of these Node files does not need the browser's types.
  const widths = await page.evaluate<number[]>(
    `Promise.all(${JSON.stringify(addresses)}.map(async (address) => {
      const picture = new Image();
      picture.src = address;
      await picture.decode();
      return picture.naturalWidth;
    }))`,
  );
  expect(widths).toEqual([192, 512, 512, 180]);
});

test('the link back to the week is tall enough to tap, in reading', async ({ page }) => {
  await signInAs(page, 'student');
  await page.goto(`/courses/${CLASS}/${YEAR}/items/${TEXT_ID}`);
  const back = page.getByRole('link', { name: '← Week 1' });
  expect(await height(back)).toBeGreaterThanOrEqual(TAP);
});

test('the link back to the week is tall enough to tap, in teaching', async ({ page }) => {
  await signInAs(page, 'teacher');
  await page.goto(`/teach/${CLASS}/${YEAR}/weeks/${WEEK_ONE}`);
  await expect(page.getByRole('button', { name: 'Add a document' })).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({
    name: 'Handout.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
  });
  await page.getByRole('link', { name: 'Handout' }).click();
  const back = page.getByRole('link', { name: '← Week 1' });
  expect(await height(back)).toBeGreaterThanOrEqual(TAP);
});

test.describe('on the narrowest screen', () => {
  test.use({ viewport: NARROW_SCREEN });

  test('Sign-in and devices with the note can be used', async ({ page }) => {
    await signInAs(page, 'student');
    await page.goto('/account/devices');
    await expect(page.getByRole('heading', { name: 'Put HS-SSOM on your phone' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Android' })).toBeVisible();
    await expectUsable(page);
  });

  test('the home page without its settings can be used, and loads again', async ({ page }) => {
    let asked = 0;
    await page.route('**/config.json', (route) => {
      asked += 1;
      return route.fulfill({ status: 404 });
    });
    await page.goto('/');
    await expect(page.getByRole('alert')).toHaveText('Sign-in is not available right now.');
    await expectUsable(page);

    const before = asked;
    await page.getByRole('button', { name: 'Load again' }).click();
    // The page was really loaded again: it asked for its settings once more.
    await expect.poll(() => asked).toBeGreaterThan(before);
    await expect(page).toHaveURL('/');
  });
});
