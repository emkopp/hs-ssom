// Signs in the way a person does, on Cognito's own pages (ADR 0015).
//
// AWS does not document those pages' fields and does not support automated access to
// them, so a change on AWS's side can break this file. It relies on as little as it can: a
// field named "username", a password field, and the Enter key. That covers a page that
// asks for both together and one that asks for the address first.
import { expect, type Locator, type Page } from '@playwright/test';
import type { TestUser } from './test-users.ts';

/** Set by global-setup.ts. */
export function testUsers(): [TestUser, TestUser] {
  return JSON.parse(process.env.E2E_TEST_USERS ?? '') as [TestUser, TestUser];
}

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

/** Where signing in leads: Courses for those who may see courses, or else the account page. */
const ARRIVAL = /^\/(courses|account)$/;

/**
 * Opens the account page, which sends a signed-out visitor to sign in, signs in, and answers
 * the question about staying signed in (spec 021). Returns where signing in led. The test
 * users may be guests, who arrive at their account page, or students, who arrive at Courses
 * (apps/web/src/routes/arrival.tsx).
 */
export async function signIn(
  page: Page,
  user: TestUser,
  stay: 'Yes' | 'Not now' = 'Not now',
): Promise<string> {
  await page.goto('/account');
  await expect(emailField(page), 'the sign-in page shows an email field').toBeVisible();
  await fillSecret(emailField(page), user.email, 'email address');

  if (!(await passwordField(page).isVisible())) {
    await emailField(page).press('Enter');
    await expect(passwordField(page), 'the sign-in page asks for a password').toBeVisible();
  }
  await fillSecret(passwordField(page), user.password, 'password');
  await passwordField(page).press('Enter');

  await expect(
    page.getByRole('heading', { name: 'Keep me signed in on this device?' }),
    'sign-in asks whether to stay signed in',
  ).toBeVisible();
  await page.getByRole('button', { name: stay }).click();

  await expect
    .poll(() => new URL(page.url()).pathname, {
      message: 'sign-in arrives at Courses or the account page',
    })
    .toMatch(ARRIVAL);
  return new URL(page.url()).pathname;
}

/**
 * The status of a request made from inside the signed-in page. The token never leaves the
 * browser, so it cannot reach this test's output.
 */
export function statusFromPage(
  page: Page,
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  body?: unknown,
) {
  return page.evaluate(
    async ({ method, path, body }) => {
      const key = Object.keys(sessionStorage).find((name) => name.startsWith('oidc.user:'));
      const stored = JSON.parse(sessionStorage.getItem(key ?? '') ?? '{}') as {
        access_token?: string;
      };
      const headers: Record<string, string> = { authorization: `Bearer ${stored.access_token}` };
      if (method === 'POST') {
        headers['content-type'] = 'application/json';
        headers['idempotency-key'] = crypto.randomUUID();
      }
      const response = await fetch(path, { method, headers, body });
      return response.status;
    },
    { method, path, ...(body === undefined ? {} : { body: JSON.stringify(body) }) },
  );
}
