// Signs in the way a person does, on Cognito's own pages (ADR 0015).
//
// AWS does not document those pages' fields and does not support automated access to
// them, so a change on AWS's side can break this file. It relies on as little as it can: a
// field named "username", a password field, and the Enter key. That covers a page that
// asks for both together and one that asks for the address first.
import { expect, type Locator, type Page } from '@playwright/test';
import type { TestUser } from './test-users.ts';

export const emailField = (page: Page) => page.locator('input[name="username"]:visible').first();
const passwordField = (page: Page) => page.locator('input[type="password"]:visible').first();

/**
 * Types a secret into a field. When a step fails, Playwright's message repeats what it was
 * asked to type, and the logs are public, so that message is replaced.
 */
async function fillSecret(field: Locator, value: string, name: string) {
  try {
    await field.fill(value);
  } catch {
    // The original error is deliberately not attached: it holds the secret.
    throw new Error(`Could not type the ${name} on the sign-in page.`);
  }
}

/** Opens the notes page, which sends a signed-out visitor to sign in, and signs in. */
export async function signIn(page: Page, user: TestUser) {
  await page.goto('/notes');
  await expect(emailField(page), 'the sign-in page shows an email field').toBeVisible();
  await fillSecret(emailField(page), user.email, 'email address');

  if (!(await passwordField(page).isVisible())) {
    await emailField(page).press('Enter');
    await expect(passwordField(page), 'the sign-in page asks for a password').toBeVisible();
  }
  await fillSecret(passwordField(page), user.password, 'password');
  await passwordField(page).press('Enter');

  await expect(
    page.getByRole('heading', { name: 'Your notes' }),
    'sign-in returns to the notes page',
  ).toBeVisible();
}
