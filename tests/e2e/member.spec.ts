// The journey of a signed-in member on a deployed site (docs/specs/011-hide-notes, R4): sign in,
// stay signed in after a refresh, be refused what a guest or student may not use, and sign out.
// It saves nothing. The test users are approved guests or students: guests arrive at their
// account page, and students at Courses.
import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { NOTES_SHOWN } from '../../packages/shared/src/notes-shown.ts';
import { openAccount } from './account-panel.ts';
import { NARROW_SCREEN, scrollsSideways, seriousAccessibilityFaults } from './brand-checks.ts';
import { emailField, signIn, statusFromPage, testUsers } from './sign-in.ts';

/** "Sign in" on the home page, in its headline panel. */
const panelSignIn = (page: Page) =>
  page
    .getByRole('region', { name: 'Come hungry. Leave on fire.' })
    .getByRole('button', { name: 'Sign in' });

test('a member signs in, reaches only what they may use, and signs out', async ({ page }) => {
  const [member] = testUsers();
  const approved = page.getByText('Your account is approved.');
  const signOut = page.getByRole('button', { name: 'Sign out' });

  let arrival = '';
  await test.step('sign in, and open the account page', async () => {
    arrival = await signIn(page, member);
    if (arrival !== '/account') await page.goto('/account');
    await expect(approved).toBeVisible();
  });

  await test.step('the page is accessible, and fits a narrow screen', async () => {
    expect(await seriousAccessibilityFaults(page)).toEqual([]);
    const usual = page.viewportSize() ?? { width: 1280, height: 720 };
    await page.setViewportSize(NARROW_SCREEN);
    expect(await scrollsSideways(page)).toBe(false);
    await page.setViewportSize(usual);
  });

  await test.step('Fast Tracks is first, and the Didache opens and moves one stop', async () => {
    const links = page.getByRole('navigation', { name: 'Your pages' }).getByRole('link');
    await expect(links.first()).toHaveText('Fast Tracks');
    await links.first().click();
    await page.getByRole('link', { name: 'The Didache' }).click();
    const heading = (name: string) => page.getByRole('heading', { level: 2, name });
    await expect(heading('Chapter 1 Two ways, and love first')).toBeVisible();
    await page.getByRole('button', { name: 'Chapter 2: Do no harm' }).click();
    await expect(heading('Chapter 2 Do no harm')).toBeFocused();
    await page.goto('/account');
  });

  await test.step('the banner leads to Irenaeus, and a second book can be read', async () => {
    await page.goto('/');
    const banner = page.locator('.fast-banner');
    await banner.getByRole('link', { name: 'Open this fast track' }).click();
    const heading = (name: RegExp) => page.getByRole('heading', { level: 2, name });
    await expect(heading(/^Book I, chapter 8 /)).toBeVisible();
    await expect(page.locator('#v-1-8-1')).toBeVisible();
    await page.getByRole('button', { name: /^Book III/ }).click();
    await expect(heading(/^Book III, chapter 1 /)).toBeFocused();
    await expect(page.locator('#v-3-1-1')).toBeVisible();
    await page.goto('/account');
  });

  await test.step('Support and Architecture are offered nowhere, and refused', async () => {
    await expect(page.getByRole('link', { name: 'Support' })).toHaveCount(0);
    for (const path of ['/support', '/support/architecture']) {
      await page.goto(path);
      await expect(page.getByText('You do not have access to this page.'), path).toBeVisible();
      await expect(page.getByRole('link', { name: 'Architecture' }), path).toHaveCount(0);
    }
    await page.goto('/account');
  });

  await test.step('a refresh needs no new sign-in', async () => {
    await page.reload();
    await expect(approved).toBeVisible();
  });

  await test.step('someone who is not an administrator is refused by the admin API', async () => {
    expect(await statusFromPage(page, 'GET', '/api/admin/queue')).toBe(403);
  });

  if (!NOTES_SHOWN) {
    await test.step('notes are offered nowhere, and an old link leads where sign-in did', async () => {
      await expect(page.getByRole('link', { name: /notes/i })).toHaveCount(0);
      await page.goto('/notes');
      await expect.poll(() => new URL(page.url()).pathname).toBe(arrival);
    });

    await test.step('the service refuses to list, add, or delete notes', async () => {
      expect(await statusFromPage(page, 'GET', '/api/notes')).toBe(403);
      expect(await statusFromPage(page, 'POST', '/api/notes', { text: 'e2e' })).toBe(403);
      expect(await statusFromPage(page, 'DELETE', `/api/notes/${randomUUID()}`)).toBe(403);
    });
  }

  await test.step('after sign-out, the account page needs a new sign-in', async () => {
    await openAccount(page);
    await signOut.click();
    // In the headline panel: spec 021 took it out of the header.
    await expect(panelSignIn(page)).toBeVisible();
    await page.goto('/account');
    await expect(emailField(page)).toBeVisible();
    await expect(approved).toHaveCount(0);
  });

  // Spec 021. The kept value is moved about inside the page and never comes here: only "yes"
  // or "no" does, so it cannot reach this test's public output.
  await test.step('a kept sign-in opens a new tab, and signing out ends it', async () => {
    const entry = 'hs-ssom.kept-sign-in';
    await signIn(page, member, 'Yes');
    await page.goto('/account/devices');
    const box = page.getByRole('checkbox', { name: 'Keep me signed in on this device' });
    await expect(box).toBeChecked();

    const other = await page.context().newPage();
    await other.goto('/account');
    await expect(other.getByText('Your account is approved.')).toBeVisible();

    const held = await page.evaluate((key) => {
      const value = localStorage.getItem(key);
      (globalThis as unknown as { held: string }).held = value ?? '';
      return value !== null;
    }, entry);
    expect(held).toBe(true);
    await openAccount(other);
    await other.getByRole('button', { name: 'Sign out' }).click();
    await expect(panelSignIn(other)).toBeVisible();
    await expect(page.getByText('You are signed out.')).toBeVisible();
    await expect(box).toHaveCount(0);
    await expect(approved).toHaveCount(0);

    // Put back, as someone with a copy would: the sign-in service refuses it.
    await page.evaluate((key) => {
      localStorage.setItem(key, (globalThis as unknown as { held: string }).held);
    }, entry);
    await page.goto('/');
    await expect(panelSignIn(page)).toBeVisible();
    await expect
      .poll(() => page.evaluate((key) => localStorage.getItem(key) === null, entry))
      .toBe(true);
    await other.close();
  });
});
