// A person's picture and links (docs/specs/023-account-and-navigation, part 2). What only a
// real browser can show: that the security rules let a picture from the other address show,
// how a chosen photo is drawn anew, and the sizes.
import type { Page } from '@playwright/test';
import { Buffer } from 'node:buffer';
import { storedPictureSize } from '../../packages/shared/src/index.ts';
import { NARROW_SCREEN, scrollsSideways, seriousAccessibilityFaults } from '../e2e/brand-checks.ts';
import { accountButton, openAccount } from '../e2e/account-panel.ts';
import { expect, signInAs, test } from './site.ts';

/** Answers for the address of picture links, with what the test server keeps. */
async function answerPictures(page: Page, refuse: () => boolean = () => false) {
  const asked: string[] = [];
  await page.route('https://shared.example/**', async (route) => {
    asked.push(route.request().url());
    if (refuse()) return route.fulfill({ status: 403 });
    const { pathname } = new URL(route.request().url());
    const kept = await page.request.get(`/api/local-files${pathname}?picture=1`);
    return route.fulfill({ contentType: 'image/jpeg', body: await kept.body() });
  });
  return asked;
}

/**
 * A photo as a phone on its side makes it: 600 by 300, red on the left and blue on the right,
 * with a note to turn it a quarter to the right, and words that stand for the place.
 */
async function photo(page: Page) {
  const drawn = await page.evaluate<string>(`(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 300;
    const pen = canvas.getContext('2d');
    pen.fillStyle = '#f00';
    pen.fillRect(0, 0, 300, 300);
    pen.fillStyle = '#00f';
    pen.fillRect(300, 0, 300, 300);
    return canvas.toDataURL('image/jpeg').split(',')[1];
  })()`);
  const plain = Buffer.from(drawn, 'base64');
  // One entry: orientation (0x0112) is 6.
  const details = Buffer.concat([
    Buffer.from(
      'Exif\0\0MM\0*\0\0\0\x08\0\x01\x01\x12\0\x03\0\0\0\x01\0\x06\0\0\0\0\0\0',
      'latin1',
    ),
    Buffer.from('SECRET-PLACE'),
  ]);
  const part = Buffer.from([0xff, 0xe1, 0, details.length + 2]);
  return Buffer.concat([plain.subarray(0, 2), part, details, plain.subarray(2)]);
}

/** The loaded pictures of the round button: their widths. */
const widths = (page: Page) =>
  accountButton(page)
    .locator('img:not(.face-next)')
    .evaluateAll((all) =>
      all.map((one) => (one as unknown as { naturalWidth: number }).naturalWidth),
    );

/** Saves a picture for the student, by the page, and waits until it shows. */
async function savePicture(page: Page) {
  await page.goto('/account', { waitUntil: 'networkidle' });
  await page.getByLabel('Picture file').setInputFiles({
    name: 'me.jpg',
    mimeType: 'image/jpeg',
    buffer: await photo(page),
  });
  await expect(page.getByRole('img', { name: 'Your new picture' })).toBeVisible();
  const [request] = await Promise.all([
    page.waitForRequest((one) => one.method() === 'PUT'),
    page.getByRole('button', { name: 'Save picture' }).click(),
  ]);
  await expect(
    page.getByRole('status').filter({ hasText: 'Your picture is saved.' }),
  ).toBeVisible();
  return Buffer.from((request.postDataJSON() as { jpeg: string }).jpeg, 'base64');
}

test('a photo is saved upright, small, and with no details, and shows', async ({ page }) => {
  await signInAs(page, 'student');
  await answerPictures(page);
  const sent = await savePicture(page);

  expect(sent.length).toBeLessThanOrEqual(40 * 1024);
  expect(sent.includes('Exif')).toBe(false);
  expect(sent.includes('SECRET-PLACE')).toBe(false);
  expect(storedPictureSize(sent, { maxBytes: 40 * 1024, maxSide: 256 })).toEqual({
    width: 256,
    height: 256,
  });
  // Turned a quarter to the right, the red half is at the top.
  const [top, bottom] = await page.evaluate<number[][]>(`(async () => {
    const bytes = Uint8Array.from(atob('${sent.toString('base64')}'), (c) => c.charCodeAt(0));
    const picture = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const pen = canvas.getContext('2d');
    pen.drawImage(picture, 0, 0);
    return [20, 235].map((y) => [...pen.getImageData(128, y, 1, 1).data]);
  })()`);
  expect(top![0]).toBeGreaterThan(200);
  expect(top![2]).toBeLessThan(60);
  expect(bottom![2]).toBeGreaterThan(200);
  expect(bottom![0]).toBeLessThan(60);

  await expect.poll(() => widths(page)).toEqual([256]);
  await expect(accountButton(page)).toHaveAccessibleName('Your account');
  await expect(page.getByRole('img', { name: 'Your picture' })).toBeVisible();

  // The pencil in the panel leads to the heading.
  await openAccount(page);
  await page.getByRole('link', { name: 'Change your picture' }).click();
  await expect(page.getByRole('heading', { name: 'Your picture' })).toBeFocused();
});

test('a picture that cannot be loaded leaves the initials, after one new link', async ({
  page,
}) => {
  await signInAs(page, 'student');
  let refusing = false;
  const asked = await answerPictures(page, () => refusing);
  await savePicture(page);

  refusing = true;
  asked.length = 0;
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByRole('alert')).toHaveText('Your picture could not be loaded.');
  await expect(accountButton(page)).toHaveText('TP');
  await expect(page.getByRole('button', { name: 'Remove picture' })).toBeVisible();
  // For the button and for the page: the first link, and one new one.
  expect(new Set(asked).size).toBeLessThanOrEqual(4);
});

test('a link that is too old is replaced by itself', async ({ page }) => {
  await signInAs(page, 'student');
  let refusals = 0;
  await answerPictures(page, () => (refusals -= 1) >= 0);
  await savePicture(page);

  refusals = 1;
  await page.reload({ waitUntil: 'networkidle' });
  await expect.poll(() => widths(page)).toEqual([256]);
});

test('links fit 320 px and 200% text, and nothing is sent to the four sites', async ({ page }) => {
  const elsewhere: string[] = [];
  page.context().on('request', (request) => {
    const { hostname } = new URL(request.url());
    if (/(facebook|fb|x|twitter|linkedin|instagram)\.com$/.test(hostname)) elsewhere.push(hostname);
  });
  await signInAs(page, 'student');
  await page.setViewportSize(NARROW_SCREEN);
  await page.goto('/account', { waitUntil: 'networkidle' });
  await page.getByLabel('Facebook').fill(`facebook.com/${'w'.repeat(100)}`);
  await page.getByLabel('X (Twitter)').fill('twitter.com/test_person');
  await page.getByRole('button', { name: 'Save links' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Your links are saved.' })).toBeVisible();
  await expect(page.getByLabel('X (Twitter)')).toHaveValue('https://x.com/test_person');
  await expect(page.getByRole('link', { name: 'Open your X page' })).toBeVisible();
  expect(await seriousAccessibilityFaults(page)).toEqual([]);

  const devtools = await page.context().newCDPSession(page);
  for (const fontSize of [16, 32]) {
    await devtools.send('Page.setFontSizes', { fontSizes: { standard: fontSize } });
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByRole('button', { name: 'Save links' })).toBeVisible();
    for (const part of await page.locator('.account-part').locator('input, button, a').all()) {
      if (!(await part.isVisible())) continue;
      const { x, width } = (await part.boundingBox())!;
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(NARROW_SCREEN.width);
    }
    expect(await scrollsSideways(page)).toBe(false);
  }
  expect(elsewhere).toEqual([]);
});

test('neither a second person nor a role view shows the first person’s picture', async ({
  browser,
  page,
}) => {
  await signInAs(page, 'student');
  await answerPictures(page);
  await savePicture(page);

  const context = await browser.newContext();
  const second = await context.newPage();
  await signInAs(second, 'teacher');
  await second.goto('/account', { waitUntil: 'networkidle' });
  await expect(second.getByRole('button', { name: 'Choose a picture' })).toBeVisible();
  await expect(second.locator('.face img')).toHaveCount(0);
  await context.close();

  // As the service would not do: a role view with a picture still shows none.
  await page.route('**/api/me', async (route) => {
    const account = (await (await route.fetch()).json()) as object;
    const session = {
      userId: null,
      name: null,
      role: 'student',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    };
    await route.fulfill({ json: { ...account, session } });
  });
  await page.reload({ waitUntil: 'networkidle' });
  await openAccount(page);
  await expect(page.getByText('You are viewing as this role.')).toBeVisible();
  await expect(page.locator('.face img')).toHaveCount(0);
});
