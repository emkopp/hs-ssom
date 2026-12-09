// The public landing page on a deployed site (spec.md User Story 4): a signed-out visitor
// sees it with no sign-in and no API request, and both buttons reach their step. Nothing
// is typed or submitted, so no account is created.
import { expect, test, type Page } from '@playwright/test';
import { emailField } from './sign-in.ts';

async function openLandingPage(page: Page) {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Holy Spirit Supernatural School of Ministry' }),
  ).toBeVisible();
  // Usable once the page has loaded its settings.
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Sign up' })).toBeEnabled();
}

test('a signed-out visitor sees the landing page, and can go to sign in or sign up', async ({
  page,
}) => {
  const apiRequests: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith('/api/')) apiRequests.push(pathname);
  });

  await test.step('the page loads over HTTPS without asking for sign-in', async () => {
    await openLandingPage(page);
    expect(new URL(page.url()).protocol).toBe('https:');
    expect(new URL(page.url()).pathname).toBe('/');
  });

  await test.step('"Sign up" reaches the sign-up page', async () => {
    await page.getByRole('button', { name: 'Sign up' }).click();
    // With "Continue with Amazon", Cognito's page has more than one heading of this name.
    const headings = page.getByRole('heading', { name: 'Sign up' });
    await expect(headings.filter({ visible: true }).first()).toBeVisible();
    await expect(emailField(page)).toBeVisible();
    // Compared without the address itself, which a failure would print.
    expect(new URL(page.url()).pathname).toBe('/signup');
  });

  await test.step('"Sign in" reaches the sign-in page', async () => {
    await openLandingPage(page);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(emailField(page)).toBeVisible();
    expect(new URL(page.url()).pathname).not.toBe('/signup');
  });

  expect(apiRequests).toEqual([]);
});
