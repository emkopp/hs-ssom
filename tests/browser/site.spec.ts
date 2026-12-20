// The built site under its real security rules.
import { expect, test } from './site.ts';

test('the home page loads, and nothing is blocked', async ({ page }) => {
  const response = await page.goto('/');
  expect(response?.headers()['content-security-policy']).toContain("default-src 'none'");
  expect(response?.headers()['referrer-policy']).toBe('no-referrer');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in' }).first()).toBeEnabled();
});

test('the watch notices what the rules block', async ({ page, faults }) => {
  await page.goto('/');
  await page.evaluate("document.body.setAttribute('style', 'color: red')");
  await expect.poll(() => faults.length).toBeGreaterThan(0);
  expect(faults.splice(0).join()).toContain('style-src');
});
