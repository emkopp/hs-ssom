// The main journey of spec 010: a teacher prepares a week and a syllabus and opens them, and a
// student then reads them. Each page is also checked for accessibility, on a wide and on a narrow screen, and
// (in site.ts) for anything the security rules block.
import type { Page } from '@playwright/test';
import { NARROW_SCREEN, scrollsSideways, seriousAccessibilityFaults } from '../e2e/brand-checks.ts';
import { NOTES_SHOWN } from '../../packages/shared/src/notes-shown.ts';
import { CLASS, CLASS_NAME, WEEK_ONE, YEAR, YEAR_NAME } from './data.ts';
import { expect, signInAs, test } from './site.ts';

const WIDE_SCREEN = { width: 1280, height: 800 };

async function expectGoodOnEveryScreen(page: Page) {
  for (const size of [NARROW_SCREEN, WIDE_SCREEN]) {
    await page.setViewportSize(size);
    expect(await seriousAccessibilityFaults(page)).toEqual([]);
    expect(await scrollsSideways(page)).toBe(false);
  }
}

const heading = (page: Page, name: string) => page.getByRole('heading', { name, level: 1 });

test('a teacher prepares a week and opens it, and a student reads it', async ({
  page: teacher,
  context,
}) => {
  await signInAs(teacher, 'teacher');
  await teacher.goto('/teach');
  await expect(teacher.getByText('1 of 1 weeks open')).toBeVisible();
  await expectGoodOnEveryScreen(teacher);
  await teacher.getByRole('link', { name: 'Go to class' }).click();
  await expect(heading(teacher, 'Week 1')).toBeVisible();
  await expect(teacher.getByText('Start with the reading.')).toBeVisible();

  await test.step('add two weeks', async () => {
    await teacher.getByRole('button', { name: 'Add weeks' }).click();
    const dialog = teacher.getByRole('dialog', { name: 'Add weeks' });
    await dialog.getByLabel('How many weeks').fill('2');
    await dialog.getByLabel('Date of the first one (optional)').fill('2026-12-23');
    await expect(dialog.getByRole('listitem')).toHaveText([
      'Week 2 · December 23',
      'Week 3 · December 30',
    ]);
    await expectGoodOnEveryScreen(teacher);
    await dialog.getByRole('button', { name: 'Add weeks' }).click();
    await expect(heading(teacher, 'Week 2')).toBeFocused();
  });

  await test.step('name it and write in it', async () => {
    await teacher.getByRole('button', { name: 'Edit name and date' }).click();
    await teacher.getByLabel('Topic (optional)').fill('Learning to listen');
    await teacher.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(heading(teacher, 'Learning to listen')).toBeVisible();

    await teacher.getByRole('button', { name: 'Add text' }).click();
    await expect(teacher.getByLabel('Title')).toBeFocused();
    await teacher.getByLabel('Title').fill('Before class');
    await teacher.getByRole('textbox', { name: 'Text' }).fill('Come rested.');
    await expectGoodOnEveryScreen(teacher);
    await teacher.getByRole('button', { name: 'Save text' }).click();
    await expect(teacher.getByRole('region', { name: 'Before class' })).toContainText(
      'Come rested.',
    );
    await expectGoodOnEveryScreen(teacher);
  });

  const week = new URL(teacher.url()).pathname.replace('/teach/', '/courses/');
  const student = await context.newPage();
  await signInAs(student, 'student');

  await test.step('a student sees only its name until it opens', async () => {
    await student.goto(`/courses/${CLASS}/${YEAR}`);
    await expect(heading(student, 'Week 1')).toBeVisible();
    const weeks = student.getByRole('list', { name: 'Weeks', exact: true });
    await expect(weeks.getByText('Not open yet · Dec 23')).toBeVisible();
    await expect(weeks.getByRole('link')).toHaveCount(1);
    await expect(student.getByRole('link', { name: 'Teach' })).toHaveCount(0);

    await student.goto(week);
    await expect(student.getByText('This week is not open yet.')).toBeVisible();
    await expect(student.getByText('Before class')).toHaveCount(0);
    await expectGoodOnEveryScreen(student);
  });

  await teacher.getByRole('button', { name: 'Open Week 2' }).click();
  await expect(teacher.getByText('Open, and shown as “This week”.')).toBeVisible();
  await expectGoodOnEveryScreen(teacher);

  await test.step('then the student opens the class on it, and goes back a week', async () => {
    await student.goto(`/courses/${CLASS}/${YEAR}`);
    await expect(heading(student, 'Learning to listen')).toBeVisible();
    await expect(student.getByRole('region', { name: 'Before class' })).toContainText(
      'Come rested.',
    );
    await expectGoodOnEveryScreen(student);

    // The list of weeks folds away on a narrow screen.
    await student.setViewportSize(NARROW_SCREEN);
    const weeks = student.getByRole('list', { name: 'Weeks', exact: true });
    await expect(weeks).toBeHidden();
    await student.getByRole('button', { name: 'Week 2 Show' }).click();
    await weeks.getByRole('link', { name: /Week 1/ }).click();
    await expect(heading(student, 'Week 1')).toBeFocused();
    await expect(weeks).toBeHidden();
    await expect(student.getByText('Start with the reading.')).toBeVisible();
  });

  await test.step('the teacher sees what students see', async () => {
    await teacher.getByRole('link', { name: 'See as a student' }).click();
    await expect(teacher.getByText('This is what students see.')).toBeVisible();
    await expect(heading(teacher, 'Learning to listen')).toBeVisible();
    await expectGoodOnEveryScreen(teacher);
    await teacher.getByRole('link', { name: 'Back to teaching' }).click();
    await expect(teacher.getByRole('button', { name: 'Close Week 2' })).toBeVisible();
  });
});

test('a teacher writes a syllabus and opens it, and a student reads it', async ({
  page: teacher,
  context,
}) => {
  await signInAs(teacher, 'teacher');
  await teacher.goto(`/teach/${CLASS}/${YEAR}`);
  const list = (page: Page) => page.getByRole('navigation', { name: 'Class', exact: true });
  await list(teacher).getByRole('link', { name: 'Syllabus Not open' }).click();
  await expect(heading(teacher, 'Syllabus')).toBeFocused();
  await teacher.getByRole('button', { name: 'Edit syllabus' }).click();
  const text = teacher.getByRole('textbox', { name: 'Syllabus', exact: true });
  await expect(text.getByRole('heading')).toHaveText([
    'About this class',
    'What you need',
    'How the class works',
  ]);
  await text.locator('p').first().click();
  await teacher.keyboard.type('We learn to listen.');
  await expectGoodOnEveryScreen(teacher);
  await teacher.getByRole('button', { name: 'Save syllabus' }).click();
  await expect(teacher.getByRole('button', { name: 'Edit syllabus' })).toBeFocused();
  await expect(teacher.getByText('We learn to listen.')).toBeVisible();

  const student = await context.newPage();
  await signInAs(student, 'student');
  await student.goto(`/courses/${CLASS}/${YEAR}/syllabus`);
  await expect(heading(student, 'Week 1')).toBeVisible();
  await expect(list(student).getByText('Syllabus')).toHaveCount(0);
  const asked = await student.request.get(`/api/courses/${CLASS}/${YEAR}/syllabus`, {
    headers: { authorization: 'Bearer student' },
  });
  expect(asked.status()).toBe(404);

  await teacher.getByRole('button', { name: 'Open syllabus' }).click();
  await expect(teacher.getByRole('button', { name: 'Close syllabus' })).toBeVisible();
  await expectGoodOnEveryScreen(teacher);

  await student.reload();
  await list(student).getByRole('link', { name: 'Syllabus' }).click();
  await expect(student.getByText('We learn to listen.')).toBeVisible();
  const schedule = student.getByRole('region', { name: 'Class schedule' });
  await expect(schedule.getByRole('row', { name: 'Week 1 To come' })).toBeVisible();
  await expectGoodOnEveryScreen(student);
  await schedule.getByRole('link', { name: 'Week 1' }).click();
  await expect(heading(student, 'Week 1')).toBeFocused();
});

for (const who of ['student', 'teacher'] as const) {
  test(`a ${who} finds no notes, and an old link to them leads to Courses`, async ({ page }) => {
    test.skip(NOTES_SHOWN, 'Notes are shown.');
    await signInAs(page, who);
    await page.goto('/notes');
    await expect(heading(page, 'Courses')).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/courses');
    await expectGoodOnEveryScreen(page);
    // This week is one press from where signing in leads (spec 011, SC-003).
    await page.getByRole('link', { name: `${CLASS_NAME} · ${YEAR_NAME}` }).click();
    await expect(heading(page, 'Week 1')).toBeVisible();

    for (const path of ['/', '/account']) {
      await page.goto(path);
      // The home page has them in its dark bar, and the other in the header.
      const name = path === '/' ? 'Quick links' : 'Your pages';
      const links = page.getByRole('navigation', { name });
      await expect(links.getByRole('link', { name: 'Courses' })).toBeVisible();
      await expect(page.getByRole('link', { name: /notes/i })).toHaveCount(0);
    }
  });
}

test('a week can be moved, closed, and deleted with the keyboard', async ({ page }) => {
  await signInAs(page, 'teacher');
  await page.goto(`/teach/${CLASS}/${YEAR}/weeks/${WEEK_ONE}`);
  await page.getByRole('button', { name: 'Add weeks' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('How many weeks')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Week 2')).toBeFocused();

  const earlier = page.getByRole('button', { name: 'Move earlier' });
  await earlier.focus();
  await page.keyboard.press('Enter');
  const weeks = page.getByRole('list', { name: 'Weeks', exact: true }).getByRole('link');
  await expect(weeks).toHaveText([/^Week 2/, /^Week 1/]);
  // It is first now, so the button does nothing more, but the keyboard is still on it.
  await expect(earlier).toBeFocused();
  await expect(earlier).toHaveAttribute('aria-disabled', 'true');

  page.on('dialog', (question) => void question.accept());
  await page.getByRole('button', { name: 'Delete week' }).focus();
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Week 1')).toBeFocused();
  await expect(weeks).toHaveCount(1);

  await page.getByRole('button', { name: 'Close Week 1' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Week 1 is not open.')).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Week 1 is closed.');
});

// How often (docs/specs/012-week-cadence).
test('a teacher adds weeks for a class that meets every 2 weeks', async ({ page }) => {
  await signInAs(page, 'teacher');
  await page.goto(`/teach/${CLASS}/${YEAR}/weeks/${WEEK_ONE}`);
  await page.getByRole('button', { name: 'Add weeks' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add weeks' });
  const often = dialog.getByRole('group', { name: 'How often' });
  await expect(often.getByRole('radio', { name: 'Every week' })).toBeChecked();
  await dialog.getByLabel('How many weeks').fill('5');
  await often.getByRole('radio', { name: 'Every 2 weeks' }).check();
  await dialog.getByLabel('Date of the first one (optional)').fill('2026-08-10');
  await expect(dialog.getByRole('listitem')).toHaveText([
    'Week 2 · August 10',
    'Week 3 · August 24',
    'Week 4 · September 7',
    'Week 5 · September 21',
    'Week 6 · October 5',
  ]);
  await expectGoodOnEveryScreen(page);
  await dialog.getByRole('button', { name: 'Add weeks' }).click();
  await expect(heading(page, 'Week 2')).toBeFocused();

  const asked = await page.request.get(`/api/courses/${CLASS}/${YEAR}?teaching=true`, {
    headers: { authorization: 'Bearer teacher' },
  });
  const { sections } = (await asked.json()) as {
    sections: { title: string; date: string | null; open: boolean }[];
  };
  expect(sections.slice(1)).toMatchObject([
    { title: 'Week 2', date: '2026-08-10', open: false },
    { title: 'Week 3', date: '2026-08-24', open: false },
    { title: 'Week 4', date: '2026-09-07', open: false },
    { title: 'Week 5', date: '2026-09-21', open: false },
    { title: 'Week 6', date: '2026-10-05', open: false },
  ]);

  // The class remembers it (SC-005), and cancelling changes nothing.
  for (let time = 1; time <= 2; time += 1) {
    await page.getByRole('button', { name: 'Add weeks' }).click();
    await expect(often.getByRole('radio', { name: 'Every 2 weeks' })).toBeChecked();
    await expect(dialog.getByLabel('Date of the first one (optional)')).toHaveValue('2026-10-19');
    await often.getByRole('radio', { name: 'Every month' }).check();
    await expect(dialog.getByLabel('Date of the first one (optional)')).toHaveValue('2026-11-02');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
  }
});
