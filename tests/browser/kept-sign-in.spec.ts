// "Keep me signed in on this device" in a real browser, under the site's real security rules
// (docs/specs/021-installable-app, part 2; ADR 0031). This test answers for the sign-in
// service: its addresses do not exist. The tokens are made up, and each is the name of a
// person the test server knows.
import { openAccount } from '../e2e/account-panel.ts';
import AxeBuilder from '@axe-core/playwright';
import type { BrowserContext, Locator, Page } from '@playwright/test';
import { NARROW_SCREEN, scrollsSideways } from '../e2e/brand-checks.ts';
import { expect, test } from './site.ts';

/** The least height of a thing to tap (FR-025). */
const TAP = 44;

const SIGN_IN = 'https://sign-in.example';
const ENTRY = 'hs-ssom.kept-sign-in';
const HEADLINE = 'Come hungry. Leave on fire.';
const BOX = 'Keep me signed in on this device';
const QUESTION = 'Keep me signed in on this device?';
const APPROVED = 'Your account is approved.';
const PERSON = 'student';

const base64Url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** What the sign-in service gives for a kept sign-in. No new refresh token comes with it. */
function renewed(person = PERSON) {
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: 'https://cognito-idp.us-east-2.amazonaws.com/us-east-2_example',
    aud: 'example-client',
    sub: person,
    iat: now,
    exp: now + 3600,
    auth_time: now,
  };
  return {
    access_token: person,
    id_token: `${base64Url({ alg: 'RS256' })}.${base64Url(claims)}.signature`,
    token_type: 'Bearer',
    expires_in: 3600,
    scope: 'openid email',
  };
}

type TokenAnswer = 'tokens' | 'refused' | 'unreachable' | Promise<void>;

/**
 * Answers for the sign-in service. Set "token" to choose how a renewal is answered,
 * "person" for whom it is, and "returns" for its sign-in page to send the person straight back, signed in.
 */
async function signInService(context: BrowserContext) {
  const service = {
    token: 'tokens' as TokenAnswer,
    person: PERSON,
    returns: false,
    renewals: 0,
    revoked: 0,
  };
  const cors = { 'access-control-allow-origin': '*' };
  await context.route(`${SIGN_IN}/**`, async (route) => {
    const { pathname, searchParams } = new URL(route.request().url());
    if (pathname === '/oauth2/revoke') {
      service.revoked += 1;
      return route.fulfill({ status: 200, headers: cors });
    }
    if (pathname === '/oauth2/authorize' && service.returns) {
      const back = new URL(searchParams.get('redirect_uri')!);
      back.searchParams.set('code', 'one-time-code');
      back.searchParams.set('state', searchParams.get('state')!);
      return route.fulfill({ status: 302, headers: { location: back.href } });
    }
    if (pathname !== '/oauth2/token') {
      // The sign-in and sign-out pages: it is enough that the site goes there.
      return route.fulfill({ contentType: 'text/html', body: '<title>Elsewhere</title>' });
    }
    if (route.request().postData()?.includes('grant_type=authorization_code')) {
      const json = { ...renewed(), refresh_token: 'example-refresh' };
      return route.fulfill({ headers: cors, json });
    }
    service.renewals += 1;
    const answer = service.token;
    if (answer === 'unreachable') return route.abort();
    if (answer === 'refused') {
      return route.fulfill({ status: 400, headers: cors, json: { error: 'invalid_grant' } });
    }
    if (answer !== 'tokens') await answer;
    return route.fulfill({ headers: cors, json: renewed(service.person) });
  });
  return service;
}

/** A browser that keeps a sign-in, in a tab that has none. */
async function keepSignIn(page: Page) {
  // Nothing of the page is still starting, so that it does not use the entry itself.
  await page.goto('/privacy', { waitUntil: 'networkidle' });
  const value = JSON.stringify({ v: 1, refreshToken: 'example-refresh' });
  // Text, so that the type check of these Node files does not need the browser's types.
  await page.evaluate(`localStorage.setItem('${ENTRY}', ${JSON.stringify(value)})`);
}

const isKept = (page: Page) => page.evaluate<boolean>(`localStorage.getItem('${ENTRY}') !== null`);

const panel = (page: Page) => page.getByRole('region', { name: HEADLINE });
const box = (page: Page) => page.getByRole('checkbox', { name: BOX });
const visitorButtons = (page: Page) => page.getByRole('button', { name: /^Sign (in|up)$/ });
const height = async (target: Locator) => (await target.boundingBox())?.height ?? 0;

/** No sideways scrolling, every button tall enough to tap, and nothing that "axe" finds. */
async function expectUsable(page: Page) {
  expect(await scrollsSideways(page)).toBe(false);
  for (const button of await page.getByRole('button').all()) {
    expect(await height(button)).toBeGreaterThanOrEqual(TAP);
  }
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);
}

/** Presses Tab until the thing has the keyboard. */
async function tabTo(page: Page, target: Locator) {
  await expect(target).toBeEnabled();
  for (let presses = 0; presses < 40; presses += 1) {
    await page.keyboard.press('Tab');
    if ((await target.and(page.locator(':focus')).count()) === 1) return;
  }
  throw new Error('The keyboard does not reach it.');
}

test('signing out in one tab ends the kept sign-in in all of them', async ({ context, page }) => {
  const service = await signInService(context);
  await keepSignIn(page);
  const pages = [page, await context.newPage(), await context.newPage()];
  const [first, second, third] = pages as [Page, Page, Page];
  // One other tab shows private words, and one the box: they are on two pages of the account.
  for (const one of [first, second]) {
    await one.goto('/account');
    await expect(one.getByText(APPROVED)).toBeVisible();
  }
  await third.goto('/account/devices');
  await expect(box(third)).toBeChecked();
  expect(service.renewals).toBe(3);

  await openAccount(first);
  await first.getByRole('button', { name: 'Sign out' }).click();
  await first.waitForURL(`${SIGN_IN}/logout?**`);
  for (const other of [second, third]) {
    await expect(other.getByRole('status')).toHaveText('You are signed out.');
    await expect(other.getByText(APPROVED)).toHaveCount(0);
    await expect(other.getByText('Test Person')).toHaveCount(0);
    await expect(other.getByRole('banner').getByRole('link')).toHaveCount(1);
    await expect(box(other)).toHaveCount(0);
  }
  expect(await isKept(second)).toBe(false);

  // Reopening does not sign in.
  const again = await context.newPage();
  await again.goto('/account');
  await again.waitForURL(`${SIGN_IN}/oauth2/authorize?**`);
});

// docs/specs/015-open-sign-up, FR-016: the home page is where someone who became staff may
// next open the site.
test('on production, a kept sign-in of someone who is staff stops being kept', async ({
  context,
  page,
  request,
}) => {
  await request.post('/test/environment/prod');
  const service = await signInService(context);
  service.person = 'administrator';
  await keepSignIn(page);
  await page.goto('/');

  await expect(page.getByRole('navigation', { name: 'Quick links' })).toBeVisible();
  await expect.poll(() => isKept(page)).toBe(false);
  // This tab stays signed in, and the account's pages offer nothing to keep it.
  await page.goto('/account');
  await expect(page.getByText(APPROVED)).toBeVisible();
  await page.goto('/account/devices');
  await expect(page.getByRole('heading', { name: 'Put HS-SSOM on your phone' })).toBeVisible();
  await expect(box(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Staying signed in' })).toHaveCount(0);
});

test('says "Loading…", and shows no visitor button, while Cognito is slow', async ({
  context,
  page,
}) => {
  const service = await signInService(context);
  let answer: () => void = () => {};
  service.token = new Promise<void>((resolve) => (answer = resolve));
  await keepSignIn(page);
  // Remembers any such button, however briefly it was there.
  await page.addInitScript(
    `new MutationObserver(() => {
      for (const button of document.querySelectorAll('button')) {
        if (/^Sign (in|up)$/.test(button.textContent)) window.visitorButton = true;
      }
    }).observe(document, { childList: true, subtree: true })`,
  );

  await page.goto('/');
  await expect.poll(() => service.renewals).toBe(1);
  await expect(panel(page).getByRole('status')).toHaveText('Loading…');
  await expect(visitorButtons(page)).toHaveCount(0);
  answer();
  await expect(page.getByRole('navigation', { name: 'Quick links' })).toBeVisible();
  expect(await page.evaluate('window.visitorButton === true')).toBe(false);
});

test.describe('on the narrowest screen, by keyboard', () => {
  test.use({ viewport: NARROW_SCREEN });

  test('after signing in, the question is answered by keyboard', async ({ context, page }) => {
    const service = await signInService(context);
    service.returns = true;
    await page.goto('/');
    await expect(box(page)).toHaveCount(0);
    await panel(page).getByRole('button', { name: 'Sign in' }).click();

    const title = page.getByRole('heading', { level: 1, name: QUESTION });
    await expect(title).toBeFocused();
    const address = new URL(page.url());
    expect(address.pathname + address.search + address.hash).toBe('/signed-in');
    await expectUsable(page);
    // Enter on the title answers nothing.
    await page.keyboard.press('Enter');
    await expect(title).toBeVisible();
    expect(await isKept(page)).toBe(false);

    const yes = page.getByRole('button', { name: 'Yes' });
    await page.keyboard.press('Tab');
    await expect(yes).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Not now' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');

    await page.waitForURL('**/courses');
    expect(await isKept(page)).toBe(true);
    // The next page took the question's place in the history.
    await page.goBack();
    await expect(panel(page)).toBeVisible();
    await expect(title).toHaveCount(0);
  });

  test('a refused sign-in is gone, and the page says it expired', async ({ context, page }) => {
    const service = await signInService(context);
    service.token = 'refused';
    await keepSignIn(page);
    await page.goto('/');
    await expect(visitorButtons(page).first()).toBeVisible();
    await expect.poll(() => isKept(page)).toBe(false);
    await expect(page.getByRole('alert')).toHaveCount(0);

    await keepSignIn(page);
    await page.goto('/account');
    await expect(page.getByRole('alert')).toHaveText('Your sign-in has expired.');
    await expectUsable(page);
    await tabTo(page, page.getByRole('button', { name: 'Sign in again' }));
  });

  test('a sign-in that cannot be checked is kept, and can be retried', async ({
    context,
    page,
  }) => {
    const service = await signInService(context);
    service.token = 'unreachable';
    await keepSignIn(page);
    await page.goto('/');
    await expect(page.getByRole('alert')).toHaveText('Your account could not be loaded.');
    await expect(visitorButtons(page)).toHaveCount(0);
    await expectUsable(page);
    expect(await isKept(page)).toBe(true);

    service.token = 'tokens';
    await tabTo(page, page.getByRole('button', { name: 'Retry' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('navigation', { name: 'Quick links' })).toBeVisible();
  });

  test('Sign-in and devices keeps and forgets, and another tab says signed out', async ({
    context,
    page,
  }) => {
    await signInService(context);
    await keepSignIn(page);
    await page.goto('/account/devices');
    await expect(box(page)).toBeChecked();
    await expect(page.getByRole('status')).toContainText('You stay signed in here until ');
    expect(await height(page.locator('.keep label'))).toBeGreaterThanOrEqual(TAP);
    await expectUsable(page);

    const other = await context.newPage();
    await other.goto('/account/devices');
    await expect(box(other)).toBeChecked();

    await tabTo(page, box(page));
    await page.keyboard.press('Space');
    await expect(box(page)).not.toBeChecked();
    await expect(page.getByRole('status')).toHaveText(
      'You are signed in until you close this tab or the app.',
    );
    expect(await isKept(page)).toBe(false);

    await expect(other.getByRole('status')).toHaveText('You are signed out.');
    await expectUsable(other);
    await tabTo(other, other.getByRole('button', { name: 'Sign in again' }));
  });
});
