// Pictures and YouTube videos (docs/specs/010-teach-and-weeks, User Story 5). YouTube itself is never
// asked: a stand-in answers in its place, and every request to another site is counted.
import type { BrowserContext, Locator, Page } from '@playwright/test';
import { storedPictureSize } from '../../packages/shared/src/index.ts';
import {
  DETAILS,
  FROM_WINDOWS,
  SECRET,
  holdsSecret,
  part,
} from '../../apps/api/tests/support/jpeg.ts';
import { NARROW_SCREEN, scrollsSideways, seriousAccessibilityFaults } from '../e2e/brand-checks.ts';
import { CLASS, WEEK_ONE, YEAR } from './data.ts';
import { expect, paste, save, signInAs, startText, test } from './site.ts';

const VIDEO = 'dQw4w9WgXcQ';
const SITE = 'http://127.0.0.1:4173';
const ID = /^[0-9a-f-]{36}$/;

const line = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
const control = (page: Page, name: string) =>
  page.getByRole('toolbar', { name: 'Formatting' }).getByLabel(name, { exact: true });
const addPicture = (page: Page) => page.getByRole('button', { name: 'Add picture' });
const file = (bytes: Uint8Array, name = 'photo.jpg', mimeType = 'image/jpeg') => ({
  name,
  mimeType,
  buffer: Buffer.from(bytes),
});
/** Whether the browser has the picture and shows it. */
const isShown = (picture: Locator) =>
  picture.evaluate<boolean, { complete: boolean; naturalWidth: number }>(
    (one) => one.complete && one.naturalWidth > 0,
  );

/** A wide photo that says where it was taken. Its place is made up. */
async function widePhoto(page: Page) {
  const base64 = await page.evaluate<string>(`(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 2400;
    canvas.height = 1200;
    const pen = canvas.getContext('2d');
    pen.fillStyle = '#b8652a';
    pen.fillRect(0, 0, 2400, 1200);
    pen.fillStyle = '#f4e3c1';
    pen.fillRect(300, 300, 900, 500);
    return canvas.toDataURL('image/jpeg').split(',')[1];
  })()`);
  const plain = [...Buffer.from(base64, 'base64')];
  const place = DETAILS.flatMap(([, { details = [] }]) => details);
  const bytes = Uint8Array.from([...plain.slice(0, 2), ...place, ...plain.slice(2)]);
  expect(holdsSecret(bytes)).toBe(true);
  return file(bytes);
}

/** Every request to another site, and what it was told about this one. YouTube is stood in for. */
async function watchOutside(context: BrowserContext) {
  const outside: { url: string; referrer: string | undefined }[] = [];
  context.on('request', (request) => {
    if (request.url().startsWith(SITE) || !request.url().startsWith('http')) return;
    outside.push({ url: request.url(), referrer: request.headers().referer });
  });
  await context.route('https://www.youtube-nocookie.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Player</title><h1>Player</h1>' }),
  );
  return outside;
}

test('a teacher adds a picture and a video, and a student sees both', async ({ page, context }) => {
  const outside = await watchOutside(context);
  await signInAs(page, 'teacher');
  const text = await startText(page, 'To look at');
  await text.click();
  await page.keyboard.type('Before');

  await control(page, 'Picture').click();
  await page
    .getByLabel('Picture', { exact: true })
    .last()
    .setInputFiles(await widePhoto(page));
  const description = page.getByLabel('Describe it for people who cannot see it');
  await description.fill('A light field on brown earth');
  expect(await seriousAccessibilityFaults(page)).toEqual([]);
  await addPicture(page).click();
  const picture = text.getByRole('img', { name: 'A light field on brown earth' });
  await expect.poll(() => isShown(picture)).toBe(true);
  await expect(description).toHaveCount(0);
  await expect(text).toBeFocused();
  await page.keyboard.type('Between');

  await control(page, 'YouTube video').click();
  await page.getByLabel('YouTube address').fill(`https://youtu.be/${VIDEO}?t=1m5s`);
  await page.getByLabel('Video title').fill('How to listen');
  expect(await seriousAccessibilityFaults(page)).toEqual([]);
  // Enter in a field adds it, and does not save the text around it.
  await page.getByLabel('Video title').press('Enter');
  await expect(text.getByRole('button', { name: 'Play video: How to listen' })).toBeVisible();
  await expect(text).toBeFocused();
  await page.keyboard.type('After');

  const body = (await save(page)) as { content: { attrs?: { id?: string } }[] };
  expect(body).toEqual({
    type: 'doc',
    content: [
      line('Before'),
      {
        type: 'picture',
        attrs: {
          id: expect.stringMatching(ID) as unknown,
          alt: 'A light field on brown earth',
          width: 1600,
          height: 800,
        },
      },
      line('Between'),
      { type: 'video', attrs: { id: VIDEO, title: 'How to listen', start: 65 } },
      line('After'),
    ],
  });

  const student = await context.newPage();
  await signInAs(student, 'student');
  await student.goto(`/courses/${CLASS}/${YEAR}`);
  const region = student.getByRole('region', { name: 'To look at' });
  const seen = region.getByRole('img', { name: 'A light field on brown earth' });
  await seen.scrollIntoViewIfNeeded();
  await expect.poll(() => isShown(seen)).toBe(true);

  await test.step('nothing but the picture is in the file', async () => {
    const answer = await student.request.get((await seen.getAttribute('src')) ?? '');
    expect(answer.headers()['content-type']).toBe('image/jpeg');
    const bytes = Uint8Array.from(await answer.body());
    expect(holdsSecret(bytes)).toBe(false);
    expect(Buffer.from(bytes).includes('Exif')).toBe(false);
    // The service's own check, which takes no file with details.
    expect(storedPictureSize(bytes)).toEqual({ width: 1600, height: 800 });
  });

  await test.step('YouTube is asked only after Play', async () => {
    for (const size of [NARROW_SCREEN, { width: 1280, height: 800 }]) {
      await student.setViewportSize(size);
      expect(await seriousAccessibilityFaults(student)).toEqual([]);
      expect(await scrollsSideways(student)).toBe(false);
    }
    const play = region.getByRole('button', { name: 'Play video: How to listen' });
    await expect(play).toContainText('Playing connects you to YouTube.');
    await expect(region.getByRole('link', { name: 'Watch on YouTube' })).toHaveAttribute(
      'href',
      `https://www.youtube.com/watch?v=${VIDEO}&t=65s`,
    );
    expect(outside).toEqual([]);

    await play.focus();
    await student.keyboard.press('Enter');
    const player = region.locator('iframe');
    await expect(player).toHaveAttribute('title', 'How to listen');
    await expect(player).toBeFocused();
    await expect(player.contentFrame().getByRole('heading', { name: 'Player' })).toBeVisible();
    expect(outside).toHaveLength(1);
    const { url, referrer } = outside[0]!;
    expect(url).toMatch(new RegExp(`^https://www\\.youtube-nocookie\\.com/embed/${VIDEO}\\?`));
    expect(new URL(url).searchParams.get('start')).toBe('65');
    // It learns which site this is, as it must, and not which page or class.
    expect(referrer).toBe(`${SITE}/`);
  });
});

test('a picture or a video that cannot be added says why', async ({ page, context }) => {
  await signInAs(page, 'teacher');
  const text = await startText(page, 'Refused');
  const box = page.locator('.text-ask');
  const says = (words: string) => expect(box.getByRole('alert')).toHaveText(words);
  const choose = box.getByLabel('Picture', { exact: true });
  const photo = file(FROM_WINDOWS);

  await control(page, 'Picture').click();
  await expect(choose).toBeFocused();
  await expect(box).toContainText('JPEG, PNG, or WebP, up to 10 MB. Location details are removed.');
  await addPicture(page).click();
  await says('Choose a picture.');
  await choose.setInputFiles(file(FROM_WINDOWS, 'moving.gif', 'image/gif'));
  await addPicture(page).click();
  await says('Only JPEG, PNG, and WebP pictures can be added.');
  await choose.setInputFiles(file(new Uint8Array(10 * 1024 * 1024 + 1)));
  await addPicture(page).click();
  await says('This picture is larger than 10 MB.');
  await choose.setInputFiles(photo);
  await addPicture(page).click();
  await says('Describe the picture, or mark it as only decoration.');
  await box.getByLabel('Only decoration').check();
  await choose.setInputFiles(file(Buffer.from('not a picture')));
  await addPicture(page).click();
  await says('This picture could not be read. Try a JPEG or PNG.');

  await context.route('**/api/local-files', (route) => route.fulfill({ status: 500 }), {
    times: 1,
  });
  await choose.setInputFiles(photo);
  await addPicture(page).click();
  await says('The file was not added. Try again.');
  await addPicture(page).click();
  await expect(text.locator('img')).toHaveAttribute('alt', '');

  await control(page, 'YouTube video').click();
  await page.getByLabel('YouTube address').fill('https://example.com/watch?v=dQw4w9WgXcQ');
  await page.getByRole('button', { name: 'Add video' }).click();
  await says('This is not the address of a YouTube video.');
  await page.getByLabel('YouTube address').fill(`https://www.youtube.com/watch?v=${VIDEO}`);
  await page.getByRole('button', { name: 'Add video' }).click();
  await says('Write a title.');
  await page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);
  await expect(text).toBeFocused();
  await expect(text.locator('.media-block')).toHaveCount(1);
});

test('closing the box while a picture is on its way adds nothing', async ({ page, context }) => {
  await signInAs(page, 'teacher');
  const text = await startText(page, 'Changed my mind');
  let goOn = () => undefined as void;
  const held = new Promise<void>((resolve) => (goOn = resolve));
  await context.route('**/api/local-files', async (route) => {
    await held;
    await route.continue();
  });
  await control(page, 'Picture').click();
  await page
    .locator('.text-ask')
    .getByLabel('Picture', { exact: true })
    .setInputFiles(file(FROM_WINDOWS));
  await page.getByLabel('Only decoration').check();
  await addPicture(page).click();
  await expect(page.getByRole('status').filter({ hasText: 'Uploading…' })).toBeVisible();
  await page.locator('.text-ask').getByRole('button', { name: 'Cancel' }).click();
  const sent = page.waitForResponse('**/api/local-files');
  goOn();
  await sent;
  await text.click();
  await page.keyboard.type('Only words');
  expect(await save(page)).toEqual({ type: 'doc', content: [line('Only words')] });
});

test('pictures and videos can be deleted, brought back, and moved', async ({ page }) => {
  await signInAs(page, 'teacher');
  const text = await startText(page, 'Moved');
  await text.click();
  await page.keyboard.type('First');
  await control(page, 'Picture').click();
  await page
    .locator('.text-ask')
    .getByLabel('Picture', { exact: true })
    .setInputFiles(file(FROM_WINDOWS));
  await page.getByLabel('Describe it for people who cannot see it').fill('A square');
  await addPicture(page).click();
  const picture = text.getByRole('img', { name: 'A square' });
  await expect.poll(() => isShown(picture)).toBe(true);
  await page.keyboard.type('Last');

  await picture.click();
  await page.keyboard.press('Delete');
  await expect(picture).toHaveCount(0);
  await control(page, 'Undo').click();
  await expect.poll(() => isShown(picture)).toBe(true);

  // Copied, it is in the text already, and a text shows a picture once.
  const copied = `<figure data-picture="${await idOf(text)}">A square</figure>`;
  await text.getByText('Last').click();
  await paste(text, copied);
  const refused = page.getByText('Pictures cannot be pasted. Use the Picture button.');
  await expect(refused).toBeVisible();
  await page.keyboard.press('End');
  await expect(refused).toHaveCount(0);

  // Cut first, it can go elsewhere.
  await picture.click();
  await page.keyboard.press('Delete');
  await text.getByText('Last').click();
  await page.keyboard.press('End');
  await paste(text, copied);
  await expect.poll(() => isShown(picture)).toBe(true);
  await paste(
    text,
    `<figure data-video="${VIDEO}" data-title="Pasted" data-start="0"><a href="https://example.com">x</a></figure>`,
  );
  await expect(text.getByRole('button', { name: 'Play video: Pasted' })).toBeVisible();

  const body = (await save(page)) as { content: { type: string }[] };
  const kinds = body.content.map(({ type }) => type);
  expect(kinds.filter((one) => one === 'picture')).toHaveLength(1);
  expect(kinds.filter((one) => one === 'video')).toHaveLength(1);
  expect(kinds.indexOf('picture')).toBeGreaterThan(
    body.content.findIndex((one) => JSON.stringify(one).includes('Last')),
  );
});

/** The stored ID of the only picture, from the address that shows it. */
async function idOf(text: Locator) {
  const address = (await text.locator('img').getAttribute('src')) ?? '';
  return /([0-9a-f-]{36})(\?|$)/.exec(address)?.[1] ?? '';
}

test('pasted and dropped pictures are refused, and the words are kept', async ({
  page,
  context,
}) => {
  const outside = await watchOutside(context);
  await signInAs(page, 'teacher');
  const text = await startText(page, 'Pasted');
  await text.click();
  const refused = page.getByText('Pictures cannot be pasted. Use the Picture button.');
  await paste(text, '<p>Words<img src="https://example.com/a.png"></p>');
  await expect(refused).toBeVisible();
  await expect(text).toContainText('Words');
  await page.keyboard.press('End');
  await expect(refused).toHaveCount(0);

  // A picture by itself, as from a screenshot.
  await text.evaluate(`(() => {
    const clipboardData = new DataTransfer();
    clipboardData.items.add(new File(['x'], 'screen.png', { type: 'image/png' }));
    document.activeElement.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
    );
  })()`);
  await expect(refused).toBeVisible();
  expect(outside).toEqual([]);
  expect(await save(page)).toEqual({ type: 'doc', content: [line('Words')] });
});

test('a picture whose link has run out is asked for once more', async ({ page, context }) => {
  await signInAs(page, 'teacher');
  await startText(page, 'Later');
  await control(page, 'Picture').click();
  await page
    .locator('.text-ask')
    .getByLabel('Picture', { exact: true })
    .setInputFiles(file(FROM_WINDOWS));
  await page.getByLabel('Describe it for people who cannot see it').fill('A square');
  await addPicture(page).click();
  await expect(page.getByRole('img', { name: 'A square' })).toBeVisible();
  await save(page);

  let refusals = 1;
  let asked = 0;
  await context.route('**/api/local-files/**', (route) =>
    refusals-- > 0 ? route.fulfill({ status: 403 }) : route.continue(),
  );
  context.on('request', (request) => {
    if (request.url().includes(`/sections/${WEEK_ONE}`)) asked += 1;
  });
  const student = await context.newPage();
  await signInAs(student, 'student');
  const picture = student.getByRole('img', { name: 'A square' });
  await student.goto(`/courses/${CLASS}/${YEAR}`);
  await expect.poll(() => isShown(picture)).toBe(true);
  expect(asked).toBe(2);

  // When new links fail too, it stops, and the description is there to read.
  refusals = Number.POSITIVE_INFINITY;
  asked = 0;
  await student.reload();
  await expect(picture).toBeVisible();
  await expect.poll(() => asked).toBe(2);
  await student.waitForLoadState('networkidle');
  expect(asked).toBe(2);
});

test('a photo that is turned by its details is stored the right way up', async ({ page }) => {
  await signInAs(page, 'teacher');
  const text = await startText(page, 'Turned');
  // "Orientation 6": the camera was held on its side.
  const turned = part(0xe1, [
    ...Buffer.from(
      'Exif\0\0MM\0*\0\0\0\x08\0\x01\x01\x12\0\x03\0\0\0\x01\0\x06\0\0\0\0\0\0',
      'latin1',
    ),
  ]);
  const photo = Uint8Array.from([...FROM_WINDOWS.slice(0, 2), ...turned, ...FROM_WINDOWS.slice(2)]);
  expect(Buffer.from(photo).includes(SECRET)).toBe(false);
  await control(page, 'Picture').click();
  await page.locator('.text-ask').getByLabel('Picture', { exact: true }).setInputFiles(file(photo));
  await page.getByLabel('Only decoration').check();
  await addPicture(page).click();
  // Stored as 16 by 8, and shown as 8 by 16.
  await expect(text.locator('img')).toHaveAttribute('width', '8');
  await expect(text.locator('img')).toHaveAttribute('height', '16');
});
