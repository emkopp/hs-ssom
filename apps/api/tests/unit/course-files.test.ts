// File type checks (research R4) and the helpers around them.
import { FILE_MAX_BYTES, downloadName, fileTypeOf } from '@hs-ssom/shared';
import { describe, expect, it } from 'vitest';
import { S3Client } from '@aws-sdk/client-s3';
import { createS3FileStore, dispositionFor } from '../../src/data/files.ts';
import { isAcceptedFile, type ReadRange } from '../../src/lib/file-check.ts';

const text = (value: string) => new TextEncoder().encode(value);

/** A ZIP file's directory and end record, as a Word file has them (no content needed). */
function zip(names: string[], comment = 0): Uint8Array {
  const body = text('x'.repeat(50));
  const entries = names.map((name) => {
    const entry = new Uint8Array(46 + name.length);
    const view = new DataView(entry.buffer);
    view.setUint32(0, 0x02014b50, true);
    view.setUint16(28, name.length, true);
    entry.set(text(name), 46);
    return entry;
  });
  const directory = Uint8Array.from(entries.flatMap((entry) => [...entry]));
  const end = new Uint8Array(22 + comment);
  const view = new DataView(end.buffer);
  view.setUint32(0, 0x06054b50, true);
  view.setUint16(8, names.length, true);
  view.setUint16(10, names.length, true);
  view.setUint32(12, directory.length, true);
  view.setUint32(16, body.length, true);
  view.setUint16(20, comment, true);
  return Uint8Array.from([...body, ...directory, ...end]);
}

const reading =
  (bytes: Uint8Array): ReadRange =>
  async (start, end) =>
    bytes.slice(start, end);

const check = (type: 'pdf' | 'docx', bytes: Uint8Array) =>
  isAcceptedFile(type, bytes.length, reading(bytes));

describe('a PDF', () => {
  it('starts with %PDF-', async () => {
    expect(await check('pdf', text('%PDF-1.7\nrest'))).toBe(true);
  });

  it.each([
    ['text', 'hello there'],
    ['too short', '%PDF'],
    ['shifted', ' %PDF-1.7'],
    ['a Word file', 'PK\u0003\u0004'],
  ])('is refused when it is %s', async (_what, content) => {
    expect(await check('pdf', text(content))).toBe(false);
  });
});

describe('a Word file', () => {
  it('is a ZIP file that lists word/document.xml', async () => {
    expect(await check('docx', zip(['[Content_Types].xml', 'word/document.xml']))).toBe(true);
  });

  it('may have a comment after its directory', async () => {
    expect(await check('docx', zip(['word/document.xml'], 40))).toBe(true);
  });

  it.each([
    ['a ZIP file of something else', zip(['readme.txt', 'word/other.xml'])],
    ['a name that only ends like it', zip(['xword/document.xml'])],
    ['an empty ZIP file', zip([])],
    ['plain text', text('just words, nothing else here')],
    ['a PDF', text('%PDF-1.7 and more words after it to be long enough')],
  ])('is refused when it is %s', async (_what, bytes) => {
    expect(await check('docx', bytes)).toBe(false);
  });

  it('is refused when the directory is cut off or points outside the file', async () => {
    const whole = zip(['word/document.xml']);
    expect(await check('docx', whole.slice(0, whole.length - 30))).toBe(false);
    const wrong = whole.slice();
    new DataView(wrong.buffer).setUint32(wrong.length - 22 + 16, 9999, true);
    expect(await check('docx', wrong)).toBe(false);
  });

  it('is refused when a read fails', async () => {
    const failing: ReadRange = () => Promise.reject(new Error('gone'));
    expect(await isAcceptedFile('docx', 100, failing)).toBe(false);
    expect(await isAcceptedFile('pdf', 100, failing)).toBe(false);
  });
});

describe('size', () => {
  it('may be up to 10 MB and must be more than nothing', async () => {
    const read: ReadRange = async (start, end) => text('%PDF-1.7').slice(start, end);
    expect(await isAcceptedFile('pdf', FILE_MAX_BYTES, read)).toBe(true);
    expect(await isAcceptedFile('pdf', FILE_MAX_BYTES + 1, read)).toBe(false);
    expect(await isAcceptedFile('pdf', 0, read)).toBe(false);
    expect(await isAcceptedFile('pdf', 1.5, read)).toBe(false);
  });
});

describe('the kind named by a file', () => {
  it.each([
    ['a.pdf', 'pdf'],
    ['A.PDF', 'pdf'],
    ['Lesson 1.Docx', 'docx'],
    ['a.b.docx', 'docx'],
  ])('%s is %s', (name, type) => expect(fileTypeOf(name)).toBe(type));

  it.each(['a.doc', 'a.txt', 'a.pdf.exe', 'pdf', '.pdf.', 'a.docx '])('%s is neither', (name) => {
    expect(fileTypeOf(name)).toBeUndefined();
  });
});

describe('the name offered for a download', () => {
  it('is the title with the right ending', () => {
    expect(downloadName('Week 1', 'pdf')).toBe('Week 1.pdf');
    expect(downloadName('Week 1.PDF', 'pdf')).toBe('Week 1.PDF');
    expect(downloadName('Week 1.pdf', 'docx')).toBe('Week 1.pdf.docx');
  });

  it('is safe in a header', () => {
    expect(dispositionFor('view', 'a.pdf')).toBe('inline');
    const saved = dispositionFor('download', 'Ünï "x"\r\nSet-Cookie: a.pdf');
    expect(saved).toMatch(
      /^attachment; filename="[A-Za-z0-9 ._-]*"; filename\*=UTF-8''[%A-Za-z0-9._-]*$/,
    );
    expect(saved).not.toMatch(/[\r\n]/);
  });
});

describe('the signed form and link', () => {
  // Made-up credentials and no network: signing is done on this computer.
  const store = createS3FileStore({
    bucket: 'example-files',
    client: new S3Client({
      region: 'us-east-2',
      credentials: { accessKeyId: 'AKIAEXAMPLE', secretAccessKey: 'example-secret' },
    }),
  });

  it('lets the browser send one file of one kind to one place, up to 10 MB, for 5 minutes', async () => {
    const before = Date.now();
    const form = await store.uploadForm('pending/one', 'docx');
    expect(form.url).toBe('https://example-files.s3.us-east-2.amazonaws.com/');
    const policy = JSON.parse(atob(form.fields.Policy ?? '')) as {
      expiration: string;
      conditions: unknown[];
    };
    const kind = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    expect(policy.conditions).toEqual(
      expect.arrayContaining([
        { bucket: 'example-files' },
        { key: 'pending/one' },
        ['content-length-range', 1, FILE_MAX_BYTES],
        ['eq', '$Content-Type', kind],
      ]),
    );
    expect(form.fields['Content-Type']).toBe(kind);
    const lasts = Date.parse(policy.expiration) - before;
    expect(lasts).toBeGreaterThan(4 * 60 * 1000);
    expect(lasts).toBeLessThanOrEqual(5 * 60 * 1000 + 5000);
  });

  it('makes a link that works for 5 minutes and says how to show the file', async () => {
    const view = new URL(
      await store.link('files/a/b/c', { use: 'view', name: 'x.pdf', type: 'pdf' }),
    );
    expect(view.host).toBe('example-files.s3.us-east-2.amazonaws.com');
    expect(view.pathname).toBe('/files/a/b/c');
    expect(view.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(view.searchParams.get('response-content-disposition')).toBe('inline');
    expect(view.searchParams.get('response-content-type')).toBe('application/pdf');

    const saved = new URL(
      await store.link('files/a/b/c', { use: 'download', name: 'Plan.pdf', type: 'pdf' }),
    );
    expect(saved.searchParams.get('response-content-disposition')).toMatch(
      /^attachment; filename="Plan.pdf"/,
    );
  });
});
