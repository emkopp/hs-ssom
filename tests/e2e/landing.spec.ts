// The public landing page on a deployed site (spec.md User Story 4): a signed-out visitor
// sees it with no sign-in and no API request, and both buttons reach their step. Nothing
// is typed or submitted, so no account is created.
import { expect, test, type Page } from '@playwright/test';
import { emailField } from './sign-in.ts';

const HEADLINE = 'Come hungry. Leave on fire.';

/** A button in the headline panel. The header and the closing band repeat them. */
const panelButton = (page: Page, name: string) =>
  page.getByRole('region', { name: HEADLINE }).getByRole('button', { name });

async function openLandingPage(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: HEADLINE })).toBeVisible();
  // Usable once the page has loaded its settings.
  await expect(panelButton(page, 'Sign in')).toBeEnabled();
  await expect(panelButton(page, 'Sign up')).toBeEnabled();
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
    const { protocol, hostname, pathname } = new URL(page.url());
    // A copy of the site on the developer's own computer has no certificate.
    if (hostname !== 'localhost') expect(protocol).toBe('https:');
    expect(pathname).toBe('/');
  });

  await test.step('"Sign up" reaches the sign-up page', async () => {
    await panelButton(page, 'Sign up').click();
    // With "Continue with Amazon", Cognito's page has more than one heading of this name.
    const headings = page.getByRole('heading', { name: 'Sign up' });
    await expect(headings.filter({ visible: true }).first()).toBeVisible();
    await expect(emailField(page)).toBeVisible();
    // Compared without the address itself, which a failure would print.
    expect(new URL(page.url()).pathname).toBe('/signup');
  });

  await test.step('"Sign in" reaches the sign-in page', async () => {
    await openLandingPage(page);
    await panelButton(page, 'Sign in').click();
    await expect(emailField(page)).toBeVisible();
    expect(new URL(page.url()).pathname).not.toBe('/signup');
  });

  expect(apiRequests).toEqual([]);
});
