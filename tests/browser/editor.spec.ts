// The editor in a real browser (docs/specs/010-teach-and-weeks, User Story 3): every control by
// mouse and by keyboard, pasting, and the warning before writing is lost.
import type { Page } from '@playwright/test';
import { CLASS, WEEK_ONE, YEAR } from './data.ts';
import { expect, paste, save, signInAs, startText, test } from './site.ts';

const words = (text: string, ...marks: string[]) => ({
  type: 'text',
  text,
  ...(marks.length > 0 ? { marks: marks.map((type) => ({ type })) } : {}),
});
const line = (text: string) => ({ type: 'paragraph', content: [words(text)] });
const item = (text: string, ...more: object[]) => ({
  type: 'listItem',
  content: [line(text), ...more],
});
const box = (kind: string, text: string) => ({
  type: 'box',
  attrs: { kind },
  content: [line(text)],
});
const linked = (text: string, href: string) => ({
  type: 'text',
  text,
  marks: [{ type: 'link', attrs: { href } }],
});

const control = (page: Page, name: string) =>
  page.getByRole('toolbar', { name: 'Formatting' }).getByLabel(name, { exact: true });

test('every control works with the mouse, and a student sees the same', async ({
  page,
  context,
}) => {
  await signInAs(page, 'teacher');
  const text = await startText(page, 'Everything');
  const type = (what: string) => page.keyboard.type(what);
  const use = (name: string) => control(page, name).click();
  const choose = (name: string, choice: string) => control(page, name).selectOption(choice);
  const next = () => page.keyboard.press('Enter');

  await text.click();
  await choose('Text style', 'Heading');
  await use('Center');
  await type('Welcome');
  await next();
  await choose('Text style', 'Normal text');
  await use('Align left');
  for (const name of ['Bold', 'Italic', 'Underline', 'Highlight']) {
    await use(name);
    await expect(control(page, name)).toHaveAttribute('aria-pressed', 'true');
    await type(name);
    await use(name);
  }
  await next();
  await use('Bulleted list');
  await type('one');
  await next();
  await use('Move in');
  await type('inner');
  await next();
  await use('Move out');
  await type('two');
  await next();
  await use('Numbered list');
  await type('first');
  await next();
  await next();
  for (const [choice, said] of [
    ['Scripture', 'Read this'],
    ['Key point', 'Know this'],
    ['To do', 'Do this'],
  ] as const) {
    await choose('Add a box', choice);
    await type(said);
    await next();
    // Enter on an empty line leaves the box.
    await next();
  }
  await use('Quote');
  await type('Said once');
  await next();
  await use('Quote');
  await type('Above');
  await use('Dividing line');
  await type('Go to ');
  await use('Link');
  await page.getByLabel('Link address').fill('example.com/page');
  await page.getByRole('button', { name: 'Add link' }).click();
  await expect(page.getByLabel('Link address')).toHaveCount(0);
  await type(' now');

  expect(await save(page)).toEqual({
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 2, align: 'center' }, content: [words('Welcome')] },
      {
        type: 'paragraph',
        content: [
          words('Bold', 'bold'),
          words('Italic', 'italic'),
          words('Underline', 'underline'),
          words('Highlight', 'highlight'),
        ],
      },
      {
        type: 'bulletList',
        content: [item('one', { type: 'bulletList', content: [item('inner')] }), item('two')],
      },
      { type: 'orderedList', content: [item('first')] },
      box('scripture', 'Read this'),
      box('key', 'Know this'),
      box('todo', 'Do this'),
      box('quote', 'Said once'),
      line('Above'),
      { type: 'rule' },
      {
        type: 'paragraph',
        content: [
          words('Go to '),
          linked('example.com/page', 'https://example.com/page'),
          words(' now'),
        ],
      },
    ],
  });

  const student = await context.newPage();
  await signInAs(student, 'student');
  await student.goto(`/courses/${CLASS}/${YEAR}`);
  const shown = student.getByRole('region', { name: 'Everything' });
  await expect(shown.getByRole('heading', { name: 'Welcome' })).toHaveCSS('text-align', 'center');
  await expect(shown.locator('mark')).toHaveText('Highlight');
  await expect(shown.locator('u')).toHaveText('Underline');
  await expect(shown.locator('li li')).toHaveText('inner');
  await expect(shown.locator('.text-box')).toHaveText([
    'ScriptureRead this',
    'Key pointKnow this',
    'To doDo this',
  ]);
  await expect(shown.locator('blockquote')).toHaveText('Said once');
  await expect(shown.getByRole('separator')).toBeVisible();
  await expect(shown.getByRole('link')).toHaveAttribute('href', 'https://example.com/page');
});

test('every control can be reached and used with the keyboard', async ({ page }) => {
  await signInAs(page, 'teacher');
  const text = await startText(page, 'By keyboard');
  const press = (key: string) => page.keyboard.press(key);
  /** From the text to a control, and the key that uses it. */
  const use = async (name: string, key = 'Enter') => {
    await press('Shift+Tab');
    for (let steps = 0; steps < 19; steps += 1) {
      if ((await page.evaluate('document.activeElement.title')) === name) break;
      await press('ArrowRight');
    }
    await expect(control(page, name)).toBeFocused();
    await press(key);
  };

  // From the title, one Tab to the toolbar and one more to the text.
  await page.getByLabel('Title').focus();
  await press('Tab');
  await expect(control(page, 'Undo')).toBeFocused();
  await press('Tab');
  await expect(text).toBeFocused();

  await page.keyboard.type('plain ');
  await use('Bold');
  await expect(text).toBeFocused();
  await page.keyboard.type('heavy');
  await use('Bold', 'Space');
  await press('Control+i');
  await page.keyboard.type(' slanted');
  await press('Control+i');
  await press('Enter');

  // A choice keeps the keyboard, because its keys choose one after another.
  await press('Shift+Tab');
  await press('Home');
  await press('ArrowRight');
  await press('ArrowRight');
  await expect(control(page, 'Text style')).toBeFocused();
  await press('ArrowDown');
  await expect(control(page, 'Text style')).toHaveValue('2');
  await expect(control(page, 'Text style')).toBeFocused();
  await press('Tab');
  await page.keyboard.type('A heading');
  await press('Enter');

  await use('Bulleted list');
  await page.keyboard.type('one');
  await press('Enter');
  await press('Tab');
  await page.keyboard.type('inner');
  await press('Enter');
  await press('Shift+Tab');
  await page.keyboard.type('two');
  await press('Shift+Enter');
  await page.keyboard.type('still two');
  await press('Enter');
  await press('Enter');
  await page.keyboard.type('linked');
  await press('Shift+Home');
  await press('Control+k');
  await expect(page.getByLabel('Link address')).toBeFocused();
  await page.keyboard.type('example.com');
  await press('Enter');
  await expect(text).toBeFocused();

  expect(await save(page)).toEqual({
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [words('plain '), words('heavy', 'bold'), words(' slanted', 'italic')],
      },
      { type: 'heading', attrs: { level: 2 }, content: [words('A heading')] },
      {
        type: 'bulletList',
        content: [
          item('one', { type: 'bulletList', content: [item('inner')] }),
          {
            type: 'listItem',
            content: [
              {
                type: 'paragraph',
                content: [words('two'), { type: 'hardBreak' }, words('still two')],
              },
            ],
          },
        ],
      },
      { type: 'paragraph', content: [linked('linked', 'https://example.com')] },
    ],
  });
});

test('undo, redo, and clearing formats', async ({ page }) => {
  await signInAs(page, 'teacher');
  const text = await startText(page, 'Changes');
  await text.click();
  await control(page, 'Text style').selectOption('Subheading');
  await control(page, 'Add a box').selectOption('Key point');
  await page.keyboard.type('Loud');
  // Quill joins changes made within a second into one step to undo.
  await page.waitForTimeout(1100);
  await page.keyboard.press('Shift+Home');
  await control(page, 'Highlight').click();
  await expect(text.locator('mark')).toHaveText('Loud');
  await control(page, 'Undo').click();
  await expect(text.locator('mark')).toHaveCount(0);
  await control(page, 'Redo').click();
  await expect(text.locator('mark')).toHaveText('Loud');
  await control(page, 'Clear formatting').click();
  expect(await save(page)).toEqual({ type: 'doc', content: [line('Loud')] });
});

test('pasting keeps the formats a text can have, and nothing else', async ({ page }) => {
  await signInAs(page, 'teacher');
  const text = await startText(page, 'Pasted');
  // As Google Docs copies, with what a careless or hostile page might add.
  await paste(
    text,
    '<b style="font-weight:normal"><h1 style="text-align:center">Title</h1>' +
      '<p><span style="font-weight:700">heavy</span> <span style="text-decoration:underline">under</span></p>' +
      '</b><p style="color:red" onclick="alert(1)">red<img src="/x.png" onerror="alert(1)"></p>' +
      '<script>alert(1)</script><p><a href="javascript:alert(1)">bad</a></p><blockquote>said</blockquote>',
  );
  await expect(text).toContainText('said');
  const body = await save(page);
  expect(body).toEqual({
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 2, align: 'center' }, content: [words('Title')] },
      {
        type: 'paragraph',
        content: [words('heavy', 'bold'), words(' '), words('under', 'underline')],
      },
      line('red'),
      line('bad'),
      box('quote', 'said'),
      // A line to go on writing after the quote.
      { type: 'paragraph' },
    ],
  });
});

test('writing is not lost by accident', async ({ page }) => {
  await signInAs(page, 'teacher');
  const text = await startText(page, '');
  const leave = () => page.getByRole('link', { name: 'Teach', exact: true }).first().click();
  const asked: string[] = [];
  let stay = true;
  page.on('dialog', (question) => {
    asked.push(`${question.type()}: ${question.message()}`);
    void (stay ? question.dismiss() : question.accept());
  });
  const address = page.url();
  await text.click();
  await page.keyboard.type('Not saved');

  await leave();
  expect(asked).toEqual(['confirm: You have writing that is not saved. Leave without saving?']);
  expect(page.url()).toBe(address);
  await expect(text).toHaveText('Not saved');

  // Closing the tab: the browser asks in its own words.
  await page.close({ runBeforeUnload: true });
  await expect.poll(() => asked.length).toBe(2);
  expect(asked[1]).toMatch(/^beforeunload/);

  stay = false;
  await leave();
  await expect(page).toHaveURL(/\/teach$/);
  expect(asked).toHaveLength(3);

  // Nothing is asked about a text that was only opened.
  await page.goto(`/teach/${CLASS}/${YEAR}/weeks/${WEEK_ONE}`);
  await page.getByRole('button', { name: 'Edit Welcome' }).click();
  await expect(text).toBeFocused();
  await leave();
  await expect(page).toHaveURL(/\/teach$/);
  expect(asked).toHaveLength(3);
});
