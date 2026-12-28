// The Architecture page in a real browser, under the site's real security rules
// (docs/specs/016-fast-tracks FR-016 to FR-022, SC-005, SC-006, SC-008).
import type { Page } from '@playwright/test';
import { NARROW_SCREEN, scrollsSideways, seriousAccessibilityFaults } from '../e2e/brand-checks.ts';
import { expect, signInAs, test } from './site.ts';

const diagram = (page: Page) => page.getByRole('group', { name: /^HS-SSOM/ });
const part = (page: Page, name: RegExp) => diagram(page).getByRole('button', { name });
const traced = (page: Page) => page.locator('.arch-node.hl');

for (const role of ['administrator', 'support'] as const) {
  test(`the ${role} role reads the diagrams and their design patterns`, async ({ page }) => {
    await signInAs(page, role);
    await page.goto('/support', { waitUntil: 'networkidle' });
    await page.getByRole('link', { name: 'Architecture' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Architecture' })).toBeVisible();
    await expect(diagram(page)).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Steps' })).toBeVisible();
    expect(await seriousAccessibilityFaults(page)).toEqual([]);

    await part(page, /^Amazon CloudFront/).click();
    await expect(traced(page).first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(traced(page)).toHaveCount(0);

    await page.getByRole('button', { name: 'Design patterns' }).click();
    await page.getByRole('button', { name: /^Path routing pattern/ }).click();
    await expect(page.locator('.arch-sites li')).toHaveCount(2);
    await expect(page.locator('.arch-marker')).toHaveCount(2);
    await page.getByRole('button', { name: /^Azure patterns/ }).click();
    await expect(page.locator('.arch-marker')).toHaveCount(0);
    await page.getByRole('button', { name: /^Valet Key/i }).click();
    await expect(page.locator('.arch-marker').first()).toBeVisible();
    expect(await seriousAccessibilityFaults(page)).toEqual([]);

    await page.getByRole('button', { name: 'ETL and analytics' }).click();
    await expect(diagram(page)).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Steps' })).toHaveCount(0);
    expect(await seriousAccessibilityFaults(page)).toEqual([]);
  });
}

test('the Architecture page fits a narrow screen, with an administrator’s full header', async ({
  page,
}) => {
  await page.setViewportSize(NARROW_SCREEN);
  await signInAs(page, 'administrator');
  for (const path of ['/support', '/support/architecture']) {
    await page.goto(path, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { level: 1 }), path).toBeVisible();
    expect(await scrollsSideways(page), path).toBe(false);
  }
  await expect(diagram(page)).toBeVisible();
  await page.getByRole('button', { name: 'Design patterns' }).click();
  await page.getByRole('button', { name: /^Path routing pattern/ }).click();
  expect(await scrollsSideways(page)).toBe(false);
  await page.getByRole('button', { name: 'ETL and analytics' }).click();
  await expect(diagram(page)).toBeVisible();
  expect(await scrollsSideways(page)).toBe(false);
});
