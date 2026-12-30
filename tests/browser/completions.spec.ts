// Completions (docs/specs/023-account-and-navigation, part 3). What only a real browser can
// show: the sizes of the form and the cards, and the whole way from recording to reading.
import { NARROW_SCREEN, scrollsSideways, seriousAccessibilityFaults } from '../e2e/brand-checks.ts';
import { CLASS_NAME, PEOPLE, YEAR_NAME } from './data.ts';
import { expect, signInAs, test } from './site.ts';

const STUDENT = PEOPLE.find(({ token }) => token === 'student')!.person.userId;
const NAME = `${CLASS_NAME} · ${YEAR_NAME}`;

test('one press records a completion for someone with one class, and they read it', async ({
  browser,
  page,
}) => {
  await signInAs(page, 'administrator');
  await page.goto(`/admin/people/${STUDENT}`, { waitUntil: 'networkidle' });
  await expect(page.getByText('No completions yet.')).toBeVisible();
  const record = page.getByRole('button', { name: 'Record completion' });
  await record.click();
  // The page has a status for each of its parts.
  const completed = page.getByRole('region', { name: 'Completed' });
  await expect(completed.getByRole('status')).toHaveText('The completion is recorded.');
  await expect(record).toBeFocused();
  await expect(page.getByRole('button', { name: `Remove ${NAME}` })).toBeVisible();

  await record.click();
  await expect(page.getByRole('alert')).toHaveText('This completion is already recorded.');

  const context = await browser.newContext();
  const student = await context.newPage();
  await signInAs(student, 'student');
  await student.goto('/account');
  await expect(student.locator('.done-list li')).toContainText([NAME]);
  await context.close();
});

test('the form and the cards fit 320 px, also with text at 200%, without faults', async ({
  page,
}) => {
  await signInAs(page, 'administrator');
  await page.setViewportSize(NARROW_SCREEN);
  await page.goto(`/admin/people/${STUDENT}`, { waitUntil: 'networkidle' });
  await page.getByLabel('Semester (optional)').fill('W'.repeat(40));
  await page.getByRole('button', { name: 'Record completion' }).click();
  const card = page.locator('.done-list li');
  await expect(card).toHaveCount(1);
  expect(await seriousAccessibilityFaults(page)).toEqual([]);

  const devtools = await page.context().newCDPSession(page);
  for (const fontSize of [16, 32]) {
    await devtools.send('Page.setFontSizes', { fontSizes: { standard: fontSize } });
    await page.reload({ waitUntil: 'networkidle' });
    await expect(card).toHaveCount(1);
    // The part's own boxes: the placement form above is wider than 320 px at 200%.
    for (const part of await page
      .locator('.account-part')
      .locator('.done-list li, select, input, button')
      .all()) {
      const { x, width } = (await part.boundingBox())!;
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(NARROW_SCREEN.width);
    }
    if (fontSize === 16) expect(await scrollsSideways(page)).toBe(false);
  }
});
