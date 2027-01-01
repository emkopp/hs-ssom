// The journey of spec 024, part 1: an administrator adds a term, builds a class, finds that a
// value in use cannot be deleted, closes the class, and deletes it. Both pages are checked at
// 320 px, with text at 200%, and for accessibility.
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
