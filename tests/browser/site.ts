// What the browser tests share: a fresh start, signing in, and watching for anything that the
// security rules block or that fails in the page.
import { test as base, expect, type Locator, type Page } from '@playwright/test';
import { CLASS, WEEK_ONE, YEAR } from './data.ts';

const ISSUER = 'https://cognito-idp.us-east-2.amazonaws.com/us-east-2_example';

/** Leaves what the sign-in library keeps in the tab after a sign-in. */
export async function signInAs(
  page: Page,
  token: 'teacher' | 'student' | 'administrator' | 'guest' | 'support' | 'waiting',
) {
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

/** Opens the editor for a new text in the first week, and gives the place for its words. */
export async function startText(page: Page, title: string) {
  await page.goto(`/teach/${CLASS}/${YEAR}/weeks/${WEEK_ONE}`);
  await page.getByRole('button', { name: 'Add text' }).click();
  await page.getByLabel('Title').fill(title);
  const text = page.getByRole('textbox', { name: 'Text', exact: true });
  await expect(text).toBeVisible();
  return text;
}

/** Saves the text, and gives what was sent to be stored. */
export async function save(page: Page): Promise<unknown> {
  const isSaving = /\/texts(\/|$)/;
  const [request] = await Promise.all([
    page.waitForRequest((one) => one.method() !== 'GET' && isSaving.test(one.url())),
    page.getByRole('button', { name: 'Save text' }).click(),
  ]);
  expect((await request.response())?.ok()).toBe(true);
  return (request.postDataJSON() as { body: unknown }).body;
}

/** What a browser gives the page when something is pasted there. */
export async function paste(where: Locator, html: string) {
  await where.focus();
  // Text, for the same reason as above.
  await where.page().evaluate(
    `(() => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/html', ${JSON.stringify(html)});
      document.activeElement.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
      );
    })()`,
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
