// The journey of spec 013: an administrator retires a program and deletes it for good. The other
// program stays as it was. The dialog is checked for accessibility, on a wide and a narrow screen.
import { NARROW_SCREEN, scrollsSideways, seriousAccessibilityFaults } from '../e2e/brand-checks.ts';
import { CLASS_NAME, OLD_CLASS_NAME, YEAR_NAME } from './data.ts';
import { expect, signInAs, test } from './site.ts';

test('an administrator deletes a retired class, and nothing else', async ({ page }) => {
  const inTeach = (name: string) => page.getByRole('heading', { name: `${name} · ${YEAR_NAME}` });
  await signInAs(page, 'administrator');
  await page.goto('/teach');
  await expect(inTeach(OLD_CLASS_NAME)).toBeVisible();

  await page.goto('/admin/lists');
  const classes = page.getByRole('region', { name: 'Programs' });
  const old = classes
    .getByRole('listitem')
    .filter({ has: page.locator(`[value="${OLD_CLASS_NAME}"]`) });
  await expect(old.getByRole('button', { name: 'Delete' })).toHaveCount(0);
  await old.getByRole('button', { name: 'Retire' }).click();
  await old.getByRole('button', { name: 'Delete' }).click();

  const dialog = page.getByRole('dialog', { name: `Delete "${OLD_CLASS_NAME}"?` });
  await expect(dialog.getByRole('heading')).toBeFocused();
  await expect(
    dialog.getByText('This will be lost for good: 1 week, 1 text, and 1 file.'),
  ).toBeVisible();
  for (const size of [NARROW_SCREEN, { width: 1280, height: 800 }]) {
    await page.setViewportSize(size);
    expect(await seriousAccessibilityFaults(page)).toEqual([]);
    expect(await scrollsSideways(page)).toBe(false);
  }

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(old.getByRole('button', { name: 'Delete' })).toBeFocused();

  await page.keyboard.press('Enter');
  await dialog.getByLabel('Type delete to confirm').fill('delete');
  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('status')).toContainText('Deleting…');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(classes.getByText(`${OLD_CLASS_NAME} was deleted.`)).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(classes.getByRole('heading', { name: 'Programs' })).toBeFocused();
  await expect(old).toHaveCount(0);

  await page.goto('/teach');
  await expect(inTeach(CLASS_NAME)).toBeVisible();
  await expect(page.getByText('1 of 1 weeks open')).toBeVisible();
  await expect(inTeach(OLD_CLASS_NAME)).toHaveCount(0);
});

test('a class with people in it cannot be deleted', async ({ page }) => {
  await signInAs(page, 'administrator');
  await page.goto('/admin/lists');
  const first = page.getByRole('region', { name: 'Programs' }).getByRole('listitem').first();
  await expect(first.getByRole('textbox', { name: 'Program name' })).toHaveValue(CLASS_NAME);
  await first.getByRole('button', { name: 'Retire' }).click();
  await first.getByRole('button', { name: 'Delete' }).click();
  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByText('2 people are placed here. Take them out on their own pages first.'),
  ).toBeVisible();
  await expect(dialog.getByRole('button')).toHaveText(['Close']);
});
