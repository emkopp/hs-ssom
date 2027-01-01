// The journeys of spec 024. An administrator adds a term, builds a class, finds that a value in
// use cannot be deleted, closes the class, and deletes it. Then a class gets a teacher and a
// student (SC-001), who see it, and no other class, and its people are copied into another.
// The pages are checked at 320 px, with text at 200%, and for accessibility.
import type { Page } from '@playwright/test';
import { NARROW_SCREEN, scrollsSideways, seriousAccessibilityFaults } from '../e2e/brand-checks.ts';
import { CLASS_NAME, YEAR_NAME } from './data.ts';
import { expect, signInAs, test } from './site.ts';

const TERM = 'Fall 2027';
const LINE = `${CLASS_NAME} · ${YEAR_NAME} · ${TERM}`;

async function fits(page: Page) {
  for (const size of [NARROW_SCREEN, { width: 1280, height: 800 }]) {
    await page.setViewportSize(size);
    const at = `${page.url()} at ${size.width}`;
    expect(await seriousAccessibilityFaults(page), at).toEqual([]);
    expect(await scrollsSideways(page), at).toBe(false);
  }
}

async function addTerm(page: Page) {
  await page.goto('/admin/lists');
  const terms = page.getByRole('region', { name: 'Terms' });
  await terms.getByLabel('New term').fill(TERM);
  await terms.getByRole('button', { name: 'Add' }).click();
  await expect(terms.getByLabel('Term name')).toHaveValue(TERM);
  return terms;
}

async function build(page: Page, title: string) {
  await page.goto('/admin/classes');
  // No group is asked for while there is none.
  await expect(page.getByRole('heading', { name: 'New class' })).toBeVisible();
  await expect(page.getByLabel(/^Group/)).toHaveCount(0);
  await page.getByLabel('Program').selectOption({ label: CLASS_NAME });
  await page.getByLabel('Year level').selectOption({ label: YEAR_NAME });
  await page.getByLabel('Term').selectOption({ label: TERM });
  await page.getByLabel('Title (optional)').fill(title);
  await page.getByLabel('Notes (optional)').fill('The key is at the desk.');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('link', { name: title })).toBeVisible();
}

test('an administrator builds a class, and deletes it once it is closed', async ({ page }) => {
  await signInAs(page, 'administrator');
  const terms = await addTerm(page);
  await fits(page);
  await build(page, 'Liturgy');
  await expect(page.getByText(LINE)).toBeVisible();
  await fits(page);

  // The term is in use, so it stays.
  await page.goto('/admin/lists');
  await terms.getByRole('button', { name: 'Retire' }).click();
  await terms.getByRole('button', { name: 'Delete' }).click();
  const refused = page.getByRole('dialog', { name: `Delete "${TERM}"?` });
  await refused.getByRole('button', { name: 'Delete for good' }).click();
  await expect(refused.getByRole('alert')).toHaveText('A class uses this. It cannot be deleted.');
  await refused.getByRole('button', { name: 'Close' }).click();
  await expect(terms.getByLabel('Term name')).toHaveValue(TERM);

  await page.goto('/admin/classes');
  await page.getByRole('link', { name: 'Liturgy' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Liturgy' })).toBeVisible();
  await fits(page);
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete "Liturgy"?' });
  await dialog.getByLabel('Type delete to confirm').fill('delete');
  await dialog.getByRole('button', { name: 'Delete for good' }).click();
  await expect(page).toHaveURL(/\/admin\/classes$/);
  await expect(page.getByText('No classes yet.')).toBeVisible();
});

test('the lists and classes fit with text at 200%', async ({ page }) => {
  const browser = await page.context().newCDPSession(page);
  await browser.send('Page.setFontSizes', { fontSizes: { standard: 32 } });
  await signInAs(page, 'administrator');
  await addTerm(page);
  await build(page, 'Liturgy');
  await page.getByRole('link', { name: 'Liturgy' }).click();
  const own = new URL(page.url()).pathname;
  await page.setViewportSize(NARROW_SCREEN);
  for (const path of ['/admin/lists', '/admin/classes', own]) {
    await page.goto(path, { waitUntil: 'networkidle' });
    expect(await scrollsSideways(page), path).toBe(false);
  }
});

/** Adds the one approved person with that role, on the page of a class. */
async function add(page: Page, as: 'teacher' | 'student') {
  await page.getByRole('button', { name: `Add a ${as}` }).click();
  const group = page.getByRole('region', { name: as === 'teacher' ? 'Teachers' : 'Students' });
  await group.getByRole('button', { name: /^Add (?!a )/ }).click();
  await expect(group.getByRole('button', { name: /^Remove / })).toBeVisible();
}

test('a teacher and a student are added to a class, and see it and no other', async ({ page }) => {
  await signInAs(page, 'administrator');
  await addTerm(page);
  await build(page, 'Liturgy');
  await build(page, 'Homiletics');
  // Nobody is added to this one, so neither of them may see it.
  await build(page, 'Preaching');

  await page.getByRole('link', { name: 'Liturgy' }).click();
  await add(page, 'teacher');
  await add(page, 'student');
  await fits(page);
  const own = new URL(page.url()).pathname;

  // Copied into the other class, after a look at who would be added.
  await page.goto('/admin/classes');
  await page.getByRole('link', { name: 'Homiletics' }).click();
  const copy = page.getByRole('region', { name: 'Copy people from another class' });
  await copy.getByLabel('Class to copy from').selectOption({ label: `Liturgy (${LINE})` });
  await expect(copy.getByRole('heading', { name: 'To add' })).toBeVisible();
  await fits(page);
  await copy.getByRole('button', { name: 'Add these people' }).click();
  await expect(copy.getByText('2 people were added.')).toBeVisible();

  // The student is taken out of the second, from the person's own page.
  const students = page.getByRole('region', { name: 'Students' });
  await students.getByRole('link').click();
  await expect(page.getByRole('heading', { name: 'Classes' })).toBeVisible();
  await fits(page);
  await page.getByRole('button', { name: 'Remove from Homiletics' }).click();
  await expect(page.getByText('The person was removed from the class.')).toBeVisible();

  await signInAs(page, 'student');
  await page.goto('/courses');
  await expect(page.getByRole('link', { name: 'Liturgy' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Homiletics' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Liturgy' }).click();
  await expect(page.getByRole('heading', { name: 'This class has not started yet' })).toBeVisible();
  await expect(page.getByText('The key is at the desk.')).toHaveCount(0);
  await fits(page);

  await signInAs(page, 'teacher');
  await page.goto('/teach');
  await expect(page.getByRole('heading', { level: 2, name: 'Liturgy' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Homiletics' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Preaching' })).toHaveCount(0);
  await fits(page);

  // Closed, it is still read by its teacher, who can change nothing.
  await signInAs(page, 'administrator');
  await page.goto(own);
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('button', { name: 'Reopen' })).toBeVisible();
  await signInAs(page, 'teacher');
  await page.goto('/teach');
  const card = page.getByRole('listitem').filter({ hasText: 'Liturgy' });
  await expect(card.getByText('Closed')).toBeVisible();
  await card.getByRole('link', { name: 'Go to class' }).click();
  await expect(page.getByText('The key is at the desk.')).toBeVisible();
  await expect(page.getByText('This class has no weeks yet.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open syllabus' })).toHaveCount(0);
  await fits(page);
});

test('the people of a class fit with text at 200%', async ({ page }) => {
  const browser = await page.context().newCDPSession(page);
  await browser.send('Page.setFontSizes', { fontSizes: { standard: 32 } });
  await signInAs(page, 'administrator');
  await addTerm(page);
  await build(page, 'Liturgy');
  await page.getByRole('link', { name: 'Liturgy' }).click();
  await add(page, 'teacher');
  await add(page, 'student');
  await page.setViewportSize(NARROW_SCREEN);
  expect(await scrollsSideways(page), 'the class').toBe(false);
  await page.getByRole('region', { name: 'Students' }).getByRole('link').click();
  await expect(page.getByRole('heading', { name: 'Classes' })).toBeVisible();
  expect(await scrollsSideways(page), 'the person').toBe(false);
});
