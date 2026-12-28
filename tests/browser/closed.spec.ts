// The site while sign-up is closed, as production is (docs/specs/014-production): the home page and
// a refused return from Amazon, on a narrow screen and with the accessibility check. The
// words are fixed by contracts/sign-up.md "The pages".
import type { Page } from '@playwright/test';
import { NARROW_SCREEN, scrollsSideways, seriousAccessibilityFaults } from '../e2e/brand-checks.ts';
import { expect, test } from './site.ts';

test.beforeEach(async ({ page, request }) => {
  // The fresh start before each test makes it open again.
  await request.post('/test/sign-up/closed');
  await page.setViewportSize(NARROW_SCREEN);
});

async function expectGoodOnANarrowScreen(page: Page) {
  expect(await seriousAccessibilityFaults(page)).toEqual([]);
  expect(await scrollsSideways(page)).toBe(false);
}

test('the home page offers only to sign in, and says that sign-up is not open', async ({
  page,
}) => {
  await page.goto('/');
  await expect(
    page.getByText('Sign-up is not open yet. If you already have an account, you can sign in.'),
  ).toBeVisible();
  await expect(
    page.getByText('Sign-up is not open yet. This page will tell you how to join when it opens.'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in' }).first()).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Sign up' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Ready to start?' })).toHaveCount(0);
  await expectGoodOnANarrowScreen(page);
});

test('a refused return from Amazon says why, and leads home', async ({ page }) => {
  await page.goto(
    '/auth/callback?error=invalid_request&error_description=Words+from+the+address&state=unknown',
  );
  await expect(page.getByRole('alert')).toHaveText(
    'Sign-in did not finish. Sign-up is not open yet, so only people who already have an ' +
      'account can sign in. This site did not keep your name or email address.',
  );
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  await expect(page.getByText('Words from the address')).toHaveCount(0);
  await expectGoodOnANarrowScreen(page);

  await page.getByRole('main').getByRole('link', { name: 'Go to the home page' }).press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Come hungry. Leave on fire.');
});
