// What the browser tests share: a fresh start, signing in, and watching for anything that the
// security rules block or that fails in the page.
import { test as base, expect, type Page } from '@playwright/test';

const ISSUER = 'https://cognito-idp.us-east-2.amazonaws.com/us-east-2_example';

/** Leaves what the sign-in library keeps in the tab after a sign-in. */
export async function signInAs(page: Page, token: 'teacher' | 'student') {
  const kept = JSON.stringify({
    access_token: token,
    token_type: 'Bearer',
    profile: { sub: token },
    expires_at: Math.floor(Date.now() / 1000) + 3600,
  });
  // Text, so that the type check of these Node files does not need the browser's types.
  await page.addInitScript(
    `sessionStorage.setItem(${JSON.stringify(`oidc.user:${ISSUER}:example-client`)}, ${JSON.stringify(kept)})`,
  );
}

export const test = base.extend<{ faults: string[] }>({
  // "auto" makes every test use this, whether it names it or not.
  faults: [
    async ({ context, request }, use) => {
      await request.post('/test/reset');
      const faults: string[] = [];
      await context.exposeFunction('reportBlocked', (what: string) => faults.push(what));
      await context.addInitScript(
        `document.addEventListener('securitypolicyviolation', (e) => reportBlocked('blocked: ' + e.violatedDirective + ' ' + e.blockedURI))`,
      );
      context.on('weberror', (error) => faults.push(`error: ${error.error().message}`));
      await use(faults);
      expect(faults).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };
