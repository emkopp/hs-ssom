// Deleting a class or year level: what can be tested without a database
// (docs/specs/013-class-cleanup/research.md). The steps are in integration/class-delete.test.ts.
import { S3Client } from '@aws-sdk/client-s3';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  createDeleteStore,
  SETTLE_SECONDS,
  stateOf,
  WORK_SECONDS,
} from '../../src/data/class-delete.ts';
import { createMemoryFileStore, createS3FileStore } from '../../src/data/files.ts';

const CLASS = '019a0000-0000-4000-8000-00000000000c';

/** A client that answers with these pages, one after another. */
function answering(...pages: (object | Error)[]) {
  const client = new S3Client({ region: 'us-east-2' });
  const send = vi.fn(async () => {
    const page = pages.shift();
    if (page instanceof Error) throw page;
    return page;
  });
  client.send = send as unknown as typeof client.send;
  const sent = () =>
    (send.mock.calls as unknown[][]).map(([one]) => (one as { input: object }).input);
  return { files: createS3FileStore({ client, bucket: 'example' }), sent };
}

describe('listing files', () => {
  it('reads every page of a long list', async () => {
    const page = (from: number, count: number) =>
      Array.from({ length: count }, (_, n) => ({ Key: `files/x/${from + n}`, Size: 5 }));
    const { files, sent } = answering(
      { Contents: page(0, 1000), IsTruncated: true, NextContinuationToken: 'more' },
      { Contents: page(1000, 2), IsTruncated: false },
    );
    const found = await files.list('files/x/');
    expect(found).toHaveLength(1002);
    expect(found.at(-1)).toEqual({ key: 'files/x/1001', size: 5 });
    expect(sent()).toMatchObject([
      { Bucket: 'example', Prefix: 'files/x/' },
      { Prefix: 'files/x/', ContinuationToken: 'more' },
    ]);
  });

  it('gives nothing when there is nothing, and fails when it cannot tell', async () => {
    expect(await answering({ IsTruncated: false }).files.list('files/x/')).toEqual([]);
    await expect(answering(new Error('refused')).files.list('files/x/')).rejects.toThrow();
  });

  it('works the same in memory', async () => {
    const files = createMemoryFileStore();
    files.put(`files/${CLASS}/y/one`, new Uint8Array(3));
    files.put('files/other/y/two', new Uint8Array(4));
    expect(await files.list(`files/${CLASS}/`)).toEqual([{ key: `files/${CLASS}/y/one`, size: 3 }]);
  });
});

describe('the state that is confirmed', () => {
  const items = [
    { pk: 'COURSE#a#b', sk: 'OUTLINE', version: 3 },
    { pk: 'COURSE#a#b', sk: 'SYLLABUS', version: 1 },
    { pk: 'COURSE#a#b', sk: 'TEXT#1', version: 2 },
  ];
  const stored = [{ key: 'files/a/b/1', size: 10 }];
  const state = stateOf('Test', items, stored);
  const at = (index: number) =>
    items.map((one, n) => (n === index ? { ...one, version: one.version + 1 } : one));

  it('is the same for the same things in any order', () => {
    expect(stateOf('Test', [...items].reverse(), stored)).toBe(state);
    expect(state).toMatch(/^[0-9a-f]{32}$/);
  });

  it.each([
    ['the name', stateOf('Other', items, stored)],
    ['an outline', stateOf('Test', at(0), stored)],
    ['the syllabus', stateOf('Test', at(1), stored)],
    ['a text', stateOf('Test', at(2), stored)],
    ['a new text', stateOf('Test', [...items, { ...items[2]!, sk: 'TEXT#2' }], stored)],
    ['a new file', stateOf('Test', items, [...stored, { key: 'files/a/b/2', size: 10 }])],
    ["a file's size", stateOf('Test', items, [{ key: 'files/a/b/1', size: 11 }])],
  ])('changes with %s', (_what, other) => {
    expect(other).not.toBe(state);
  });

  it('does not change with an unfinished upload, which expires by itself', () => {
    const upload = { pk: 'COURSE#a#b', sk: 'UPLOAD#1' };
    expect(stateOf('Test', [...items, upload], stored)).toBe(state);
  });
});

describe('what protects a delete', () => {
  const infra = (path: string) =>
    readFileSync(new URL(`../../../../infra/modules/${path}`, import.meta.url), 'utf8');
  const timeoutOf = (name: string) => {
    const [, block = ''] = infra('api/main.tf').split(`module "${name}" {`);
    return Number(/^\s*timeout\s*=\s*(\d+)/m.exec(block)?.[1]);
  };

  it('waits longer than any request that may still place someone or save a course', () => {
    for (const name of ['admin', 'courses']) {
      expect(timeoutOf(name)).toBeGreaterThan(0);
      expect(SETTLE_SECONDS).toBeGreaterThan(timeoutOf(name));
    }
  });

  it('may list course files only, and the limit reaches the policy', () => {
    const [, block = ''] = infra('api/main.tf').split('"s3:ListBucket"');
    expect(block).toMatch(
      /^\][^{}]*Condition = \{ StringLike = \{ "s3:prefix" = "files\/\*" \} \}/,
    );
    // OpenTofu drops a field that the type does not name, without a word.
    expect(infra('function/variables.tf')).toMatch(/Condition\s+= optional\(/);
  });

  it('leaves time to wait and to finish what was started', () => {
    expect(WORK_SECONDS).toBeGreaterThan(SETTLE_SECONDS);
    expect(WORK_SECONDS).toBeLessThan(30);
  });

  it.each(['', '../x', 'LIST#CLASS', `${CLASS}/`])(
    'never looks anything up for an ID like "%s"',
    async (id) => {
      const send = vi.fn();
      const list = vi.fn();
      const store = createDeleteStore({
        client: { send } as never,
        peopleTable: 'people',
        coursesTable: 'courses',
        people: { entries: send, listByStatus: send, get: send },
        files: { list, remove: list },
      });
      await expect(store.material('class', id)).rejects.toThrow();
      await expect(
        store.remove({ kind: 'class', id, state: '', actorId: 'a', requestKey: 'k' }),
      ).rejects.toThrow();
      expect(send).not.toHaveBeenCalled();
      expect(list).not.toHaveBeenCalled();
    },
  );
});

describe('the state of a built class (spec 024)', () => {
  const items = [{ pk: `COURSE#${CLASS}`, sk: 'OUTLINE', version: 1 }];

  it('changes with the version of the class, and with its material', () => {
    const shown = stateOf('1', items, []);
    expect(stateOf('1', [...items], [])).toBe(shown);
    expect(stateOf('2', items, [])).not.toBe(shown);
    expect(stateOf('1', items, [{ key: `files/${CLASS}/one`, size: 3 }])).not.toBe(shown);
  });
});
