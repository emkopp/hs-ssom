// The main journey on a deployed site, with the two test users (spec.md User Story 1):
// sign in, add a note, refresh, sign out and in, check that neither user sees or can
// delete the other's notes, and delete. It writes test notes only, as test users, and
// removes them when it passes.
import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { NARROW_SCREEN, scrollsSideways, seriousAccessibilityFaults } from './brand-checks.ts';
import { emailField, signIn } from './sign-in.ts';
import type { TestUser } from './test-users.ts';

/** Set by global-setup.ts. */
function testUsers(): [TestUser, TestUser] {
  return JSON.parse(process.env.E2E_TEST_USERS ?? '') as [TestUser, TestUser];
}

/** Characters that must come back unchanged, and be shown as text rather than as HTML. */
const noteText = (owner: string) => `e2e ${owner} ${randomUUID()} <b>not bold</b> 🎉`;

// Not "getByText" on the whole page: the same text is in the box while it is being typed.
const listed = (page: Page, text: string) => page.getByRole('listitem').filter({ hasText: text });

async function addNote(page: Page, text: string) {
  const box = page.getByRole('textbox', { name: 'New note' });
  await box.fill(text);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  // Newest first, so a new note is at the top. The box is emptied only after the save.
  await expect(page.getByRole('listitem').first()).toContainText(text);
  await expect(box).toHaveValue('');
}

async function deleteNote(page: Page, text: string) {
  await listed(page, text).getByRole('button', { name: 'Delete' }).click();
  await expect(listed(page, text)).toHaveCount(0);
}

/**
 * Asks the API, from inside the signed-in page, to act on a note. The token never leaves
 * the browser, so it cannot reach this test's output.
 */
function apiFromPage(page: Page, method: 'GET' | 'DELETE', noteText: string, noteId = '') {
  return page.evaluate(
    async ({ method, noteText, noteId }) => {
      const key = Object.keys(sessionStorage).find((name) => name.startsWith('oidc.user:'));
      const stored = JSON.parse(sessionStorage.getItem(key ?? '') ?? '{}') as {
        access_token?: string;
      };
      const path = method === 'GET' ? '/api/notes' : `/api/notes/${noteId}`;
      const response = await fetch(path, {
        method,
        headers: { authorization: `Bearer ${stored.access_token}` },
      });
      if (method === 'DELETE') return { status: response.status, id: '' };
      const body = (await response.json()) as { notes?: { id: string; text: string }[] };
      const found = body.notes?.find((note) => note.text === noteText);
      return { status: response.status, id: found?.id ?? '' };
    },
    { method, noteText, noteId },
  );
}

/** The status of a request made from inside the signed-in page, as above. */
function statusFromPage(page: Page, path: string) {
  return page.evaluate(async (path) => {
    const key = Object.keys(sessionStorage).find((name) => name.startsWith('oidc.user:'));
    const stored = JSON.parse(sessionStorage.getItem(key ?? '') ?? '{}') as {
      access_token?: string;
    };
    const response = await fetch(path, {
      headers: { authorization: `Bearer ${stored.access_token}` },
    });
    return response.status;
  }, path);
}

test('a user keeps notes across a refresh and a new sign-in, and sees only their own', async ({
  browser,
  page,
}) => {
  const [first, second] = testUsers();
  const firstNote = noteText('first');
  const secondNote = noteText('second');

  await test.step('sign in and add a note', async () => {
    await signIn(page, first);
    await addNote(page, firstNote);
  });

  // Reports rule names only, so no note text reaches the public log.
  await test.step('the notes page is accessible, and fits a narrow screen', async () => {
    expect(await seriousAccessibilityFaults(page)).toEqual([]);
    const usual = page.viewportSize() ?? { width: 1280, height: 720 };
    await page.setViewportSize(NARROW_SCREEN);
    expect(await scrollsSideways(page)).toBe(false);
    await page.setViewportSize(usual);
  });

  await test.step('the note stays after a refresh, with no new sign-in', async () => {
    await page.reload();
    await expect(listed(page, firstNote)).toBeVisible();
  });

  await test.step('after sign-out, notes need a new sign-in', async () => {
    await page.getByRole('button', { name: 'Sign out' }).click();
    // Back on the landing page, which offers sign-in again.
    // In the header: the page offers it again further down.
    await expect(page.getByRole('banner').getByRole('button', { name: 'Sign in' })).toBeVisible();
    await page.goto('/notes');
    await expect(emailField(page)).toBeVisible();
    await expect(listed(page, firstNote)).toHaveCount(0);
  });

  await test.step('the note is still there after signing in again', async () => {
    await signIn(page, first);
    await expect(listed(page, firstNote)).toBeVisible();
  });

  // A separate "context" is like a second browser: nothing is shared with the first.
  const otherContext = await browser.newContext();
  try {
    const otherPage = await otherContext.newPage();

    await test.step('the second user does not see the first note', async () => {
      await signIn(otherPage, second);
      // Their own new note shows that their list loaded, so the absence means something.
      // Newest first, so a leaked note from moments ago would be on this first page.
      await addNote(otherPage, secondNote);
      await expect(listed(otherPage, firstNote)).toHaveCount(0);
    });

    await test.step('the first user does not see the second note', async () => {
      await page.reload();
      await expect(listed(page, firstNote)).toBeVisible();
      await expect(listed(page, secondNote)).toHaveCount(0);
    });

    await test.step('a guest is refused by the admin API', async () => {
      expect(await statusFromPage(page, '/api/admin/queue')).toBe(403);
    });

    await test.step("the second user cannot delete the first user's note", async () => {
      const { id } = await apiFromPage(page, 'GET', firstNote);
      expect(id).not.toBe('');
      // The same answer as for any note the caller does not have.
      expect((await apiFromPage(otherPage, 'DELETE', firstNote, id)).status).toBe(204);
      await page.reload();
      await expect(listed(page, firstNote)).toBeVisible();
    });

    await test.step('each user deletes their own note, and it stays deleted', async () => {
      await deleteNote(page, firstNote);
      await page.reload();
      // The list has loaded once the add form is there.
      await expect(page.getByRole('textbox', { name: 'New note' })).toBeVisible();
      await expect(listed(page, firstNote)).toHaveCount(0);
      await deleteNote(otherPage, secondNote);
    });
  } finally {
    await otherContext.close();
  }
});
