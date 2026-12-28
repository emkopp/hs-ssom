// Tables in a real browser (docs/specs/010-teach-and-weeks/research.md R7): nothing that people do
// around or in a table may scramble its words.
import type { Locator, Page } from '@playwright/test';
import { NARROW_SCREEN, scrollsSideways, seriousAccessibilityFaults } from '../e2e/brand-checks.ts';
import { CLASS, WEEK_ONE, YEAR } from './data.ts';
import { expect, paste, save, signInAs, startText, test } from './site.ts';

const control = (page: Page, name: string) =>
  page.getByRole('toolbar', { name: 'Formatting' }).getByLabel(name, { exact: true });
const cell = (text: Locator, row: number, column: number) =>
  text.getByRole('textbox', { name: `Row ${row}, column ${column}`, exact: true });
const tool = (text: Locator, name: string) =>
  text.getByRole('group', { name: 'Table', exact: true }).getByRole('button', { name });

interface Node {
  type: string;
  text?: string;
  content?: Node[];
}
const wordsOf = (node: Node): string =>
  node.type === 'hardBreak' ? '\n' : (node.text ?? (node.content ?? []).map(wordsOf).join(''));
/** The words of each cell of the first table that was saved. */
const gridOf = (body: unknown) =>
  (body as Node).content
    ?.find((node) => node.type === 'table')
    ?.content?.map((row) => row.content?.map(wordsOf));

async function startTable(page: Page) {
  await signInAs(page, 'teacher');
  const text = await startText(page, 'With a table');
  await text.click();
  await page.keyboard.type('Before');
  await control(page, 'Table').click();
  await expect(cell(text, 1, 1)).toBeFocused();
  return text;
}

test('a table is filled in, changed, and shown to a student', async ({ page, context }) => {
  const text = await startTable(page);
  await expect(text.getByRole('textbox')).toHaveCount(9);
  for (const words of ['Day', 'Read', 'Pray']) {
    await page.keyboard.type(words);
    await page.keyboard.press('Tab');
  }
  // Tab goes on to the next row, and Enter makes a new line in the cell.
  await expect(cell(text, 2, 1)).toBeFocused();
  await page.keyboard.type('Monday');
  await page.keyboard.press('Enter');
  await page.keyboard.type('and Tuesday');
  await tool(text, 'Add row').click();
  await expect(cell(text, 3, 1)).toBeFocused();
  await page.keyboard.type('Friday');
  await tool(text, 'Add column').click();
  await expect(cell(text, 1, 2)).toBeFocused();
  await page.keyboard.type('New');
  await cell(text, 4, 1).click();
  await tool(text, 'Delete row 4').click();
  await cell(text, 1, 4).click();
  await tool(text, 'Delete column 4').click();

  for (const size of [NARROW_SCREEN, { width: 1280, height: 800 }]) {
    await page.setViewportSize(size);
    expect(await seriousAccessibilityFaults(page)).toEqual([]);
    expect(await scrollsSideways(page)).toBe(false);
  }
  // Saved while the keyboard is in a cell.
  await cell(text, 3, 2).fill('John 3');
  await expect(cell(text, 3, 2)).toBeFocused();
  const body = await save(page);
  expect(gridOf(body)).toEqual([
    ['Day', 'New', 'Read'],
    ['Monday\nand Tuesday', '', ''],
    ['Friday', 'John 3', ''],
  ]);
  expect((body as Node).content?.map((node) => node.type)).toEqual(['paragraph', 'table']);

  const student = await context.newPage();
  await signInAs(student, 'student');
  await student.goto(`/courses/${CLASS}/${YEAR}`);
  const shown = student.getByRole('region', { name: 'With a table' });
  await expect(shown.getByRole('columnheader')).toHaveText(['Day', 'New', 'Read']);
  await expect(shown.getByRole('cell')).toHaveText([
    /Monday\s*and Tuesday/,
    '',
    '',
    'Friday',
    'John 3',
    '',
  ]);
  await student.setViewportSize(NARROW_SCREEN);
  expect(await scrollsSideways(student)).toBe(false);
  expect(await seriousAccessibilityFaults(student)).toEqual([]);
});

test('keys at the edges of a cell and of a table lose nothing', async ({ page }) => {
  const text = await startTable(page);
  const press = (key: string) => page.keyboard.press(key);
  await page.keyboard.type('a');
  await press('Home');
  for (const key of ['Backspace', 'ArrowLeft', 'ArrowUp']) await press(key);
  await press('End');
  for (const key of ['Delete', 'ArrowRight', 'ArrowDown', 'Control+b']) await press(key);
  await expect(cell(text, 1, 1)).toBeFocused();
  await expect(cell(text, 1, 1)).toHaveValue('a');

  // Escape goes to the table's buttons and back.
  await press('Escape');
  await expect(tool(text, 'Add row')).toBeFocused();
  await press('Escape');
  await expect(cell(text, 1, 1)).toBeFocused();

  // After the table, Backspace goes into it rather than deleting it.
  await cell(text, 3, 3).fill('z');
  await text.locator('> p').last().click();
  await press('Backspace');
  await expect(cell(text, 3, 3)).toBeFocused();
  await text.locator('> p').first().click();
  await press('End');
  await press('Delete');
  await expect(cell(text, 1, 1)).toBeFocused();

  // A format for the words beside the table does not reach into it.
  await text.locator('> p').last().click();
  await control(page, 'Bulleted list').click();
  await page.keyboard.type('After');
  await control(page, 'Bold').click();
  await cell(text, 2, 2).click();
  await expect(cell(text, 2, 2)).toBeFocused();
  await page.keyboard.type('middle');
  await expect(cell(text, 2, 2)).toHaveValue('middle');

  const body = (await save(page)) as Node;
  expect(gridOf(body)).toEqual([
    ['a', '', ''],
    ['', 'middle', ''],
    ['', '', 'z'],
  ]);
  expect(body.content?.map((node) => node.type)).toEqual(['paragraph', 'table', 'bulletList']);
});

test('undo brings back rows, words, and a deleted table', async ({ page }) => {
  const text = await startTable(page);
  const undo = () => control(page, 'Undo').click();
  await page.keyboard.type('kept');
  await tool(text, 'Add row').click();
  await expect(text.getByRole('textbox')).toHaveCount(12);
  await undo();
  await expect(text.getByRole('textbox')).toHaveCount(9);
  await expect(cell(text, 1, 1)).toHaveValue('kept');

  await tool(text, 'Delete table').click();
  await expect(text.getByRole('textbox')).toHaveCount(0);
  await undo();
  await expect(cell(text, 1, 1)).toHaveValue('kept');
  await undo();
  await expect(cell(text, 1, 1)).toHaveValue('');
  await control(page, 'Redo').click();
  await expect(cell(text, 1, 1)).toHaveValue('kept');

  // Deleting everything leaves a text that can be written in.
  await text.locator('> p').first().click();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Delete');
  await page.keyboard.type('Empty again');
  expect(await save(page)).toEqual({
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Empty again' }] }],
  });
});

test('a table can be pasted, and words can be pasted in a cell', async ({ page }) => {
  await signInAs(page, 'teacher');
  const text = await startText(page, 'Pasted table');
  await paste(
    text,
    '<p>Above</p><table style="width:90%"><tr><td rowspan="2">Both</td><td><b>One</b></td></tr>' +
      '<tr><td>Two</td></tr></table><p>Below</p>',
  );
  await expect(cell(text, 1, 1)).toHaveValue('Both');
  // From the text into a cell, through the browser's own copying and pasting.
  await text.getByText('Above').dblclick({ position: { x: 10, y: 10 } });
  await page.keyboard.press('Control+c');
  await cell(text, 2, 1).click();
  await page.keyboard.press('Control+v');
  await expect(cell(text, 2, 1)).toHaveValue('Above');
  const body = (await save(page)) as Node;
  expect(gridOf(body)).toEqual([
    ['Both', 'One'],
    ['Above', 'Two'],
  ]);
  expect(body.content?.map(wordsOf)).toEqual(['Above', 'BothOneAboveTwo', 'Below']);
});

test('a table stops growing at 20 rows and 8 columns, and keeps its headings', async ({ page }) => {
  const text = await startTable(page);
  await expect(tool(text, 'Delete row 1')).toHaveAttribute('aria-disabled', 'true');
  for (let rows = 3; rows < 20; rows += 1) await tool(text, 'Add row').click();
  await expect(tool(text, 'Add row')).toHaveAttribute('aria-disabled', 'true');
  for (let columns = 3; columns < 8; columns += 1) await tool(text, 'Add column').click();
  await expect(tool(text, 'Add column')).toHaveAttribute('aria-disabled', 'true');
  // It says it cannot be used, but can be pressed. Playwright has to be told to.
  await tool(text, 'Add column').click({ force: true });
  await expect(text.getByRole('textbox')).toHaveCount(160);
  for (let columns = 8; columns > 1; columns -= 1) await tool(text, 'Delete column').click();
  await expect(tool(text, 'Delete column 1')).toHaveAttribute('aria-disabled', 'true');
  expect(gridOf(await save(page))).toHaveLength(20);
});

test('an older table with joined or formatted cells is kept exactly, or deleted', async ({
  page,
}) => {
  await signInAs(page, 'teacher');
  const words = (text: string, marks?: object[]) => ({
    type: 'paragraph',
    content: [{ type: 'text', text, ...(marks ? { marks } : {}) }],
  });
  const older = {
    type: 'doc',
    content: [
      {
        type: 'table',
        content: [
          {
            type: 'tableRow',
            content: [
              {
                type: 'tableHeader',
                attrs: { colspan: 2, rowspan: 1 },
                content: [words('Joined')],
              },
            ],
          },
          {
            type: 'tableRow',
            content: [
              { type: 'tableCell', content: [words('Heavy', [{ type: 'bold' }])] },
              { type: 'tableCell', content: [words('Plain')] },
            ],
          },
        ],
      },
      words('After it'),
    ],
  };
  const added = await page.request.post(
    `/api/courses/${CLASS}/${YEAR}/sections/${WEEK_ONE}/texts`,
    {
      headers: {
        authorization: 'Bearer teacher',
        'idempotency-key': '019a0000-0000-4000-8000-00000000ffff',
      },
      data: { title: 'Older', body: older },
    },
  );
  expect(added.status()).toBe(201);

  await page.goto(`/teach/${CLASS}/${YEAR}/weeks/${WEEK_ONE}`);
  const text = page.getByRole('textbox', { name: 'Text', exact: true });
  await page.getByRole('button', { name: 'Edit Older' }).click();
  await expect(
    text.getByText('This table can be kept or deleted, but not edited here.'),
  ).toBeVisible();
  await expect(text.getByRole('textbox')).toHaveCount(0);
  await text.getByText('After it').click();
  await page.keyboard.press('End');
  await page.keyboard.type(', more');
  expect(await save(page)).toEqual({
    ...older,
    content: [older.content[0], words('After it, more')],
  });

  await page.getByRole('button', { name: 'Edit Older' }).click();
  await text.getByRole('button', { name: 'Delete table' }).click();
  // An empty line is left where it was.
  expect(await save(page)).toEqual({
    type: 'doc',
    content: [{ type: 'paragraph' }, words('After it, more')],
  });
});
