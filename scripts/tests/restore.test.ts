// "npm run restore" (docs/specs/014-production, research R12, contracts/commands.md "restore").
// Everything is faked (fake-recovery.ts): nothing here reaches AWS. All people are made up.
import { describe, expect, it } from 'vitest';
import { parseCommand, runRestore, type Deps } from '../restore.ts';
import { pictureKey } from '../../apps/api/src/data/person-pictures.ts';
import { fakeCloud, FILES, memoryBackend, RECOVERY, SHARED, type Item } from './fake-recovery.ts';

const DAY = 24 * 60 * 60 * 1000;
const PEOPLE = 'hs-ssom-prod-people';
const COURSES = 'hs-ssom-prod-courses';
const NOW = new Date('2027-01-20T12:00:30Z');
const AT = new Date('2027-01-19T18:30:00Z');
const BEFORE = new Date(AT.getTime() - DAY);
const AFTER = new Date(AT.getTime() + 60 * 60 * 1000);
const typed = (date: Date) => `${date.toISOString().slice(0, 16)}Z`;

const s = (S: string) => ({ S });
const n = (value: number) => ({ N: String(value) });
const list = (...values: string[]) => ({ L: values.map(s) });

interface Who {
  status?: string;
  roles?: string[];
  placements?: [string, string][];
  name?: string;
}
const person = (id: string, over: Who = {}): Item => ({
  pk: s(`PERSON#${id}`),
  sk: s('PROFILE'),
  userId: s(id),
  email: s(`${id}@example.com`),
  name: s(over.name ?? `Name ${id}`),
  status: s(over.status ?? 'approved'),
  roles: list(...(over.roles ?? ['guest'])),
  placements: {
    L: (over.placements ?? []).map(([classId, yearId]) => ({
      M: { classId: s(classId), yearId: s(yearId) },
    })),
  },
  version: n(1),
});
const count = (total: number): Item => ({ pk: s('COUNT#ADMIN'), sk: s('COUNT'), total: n(total) });
const COURSE = 'COURSE#c1#y1';
const file = (id: string) => `files/c1/y1/${id}`;
const outline = (version: number, ...items: [string, 'text' | 'document'][]): Item => ({
  pk: s(COURSE),
  sk: s('OUTLINE'),
  version: n(version),
  sections: {
    L: [
      {
        M: {
          id: s('w1'),
          items: { L: items.map(([id, kind]) => ({ M: { id: s(id), kind: s(kind) } })) },
        },
      },
    ],
  },
});
const text = (id: string, words: string, pictures: string[] = []): Item => ({
  pk: s(COURSE),
  sk: s(`TEXT#${id}`),
  version: n(1),
  body: s(
    JSON.stringify({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: words }] },
        ...pictures.map((picture) => ({ type: 'picture', attrs: { id: picture } })),
      ],
    }),
  ),
});

interface State {
  people?: Item[];
  courses?: Item[];
}

/** `then` at the chosen time, `now` as the tables are. */
function world(then: State, now: State, at = AT, start = NOW) {
  const backend = memoryBackend();
  const cloud = fakeCloud(backend, start);
  backend.set(PEOPLE, now.people ?? []);
  backend.set(COURSES, now.courses ?? []);
  cloud.remember(at, PEOPLE, then.people ?? []);
  cloud.remember(at, COURSES, then.courses ?? []);
  const lines: string[] = [];
  const questions: string[] = [];
  const answers = { give: 'no', name: 'prod' };
  const deps: Deps = {
    env: { AWS_PROFILE: 'example' },
    isTTY: true,
    async ask(question) {
      questions.push(question);
      return question.includes('Give this back') ? answers.give : answers.name;
    },
    log: (line) => lines.push(line),
    now: cloud.now,
    sleep: cloud.wait,
    dynamo: cloud.sender,
    s3: cloud.sender,
    timeZone: 'America/New_York',
  };
  const run = (time: string = typed(at)) => runRestore(['prod', time], deps);
  const items = async (table: typeof PEOPLE | typeof COURSES) =>
    new Map((await backend.all(table)).map((item) => [`${item.pk!.S} ${item.sk!.S}`, item]));
  const said = () => lines.join('\n');
  const writes = () =>
    cloud.sent.filter(
      ({ name, input }) =>
        ['PutItem', 'DeleteItem', 'CopyObject'].includes(name) ||
        (name === 'DeleteObject' && (input.Bucket === FILES || input.Bucket === SHARED)),
    );
  return { backend, cloud, deps, lines, questions, answers, run, items, said, writes };
}

describe('the command line', () => {
  it('reads a time in UTC, and "confirm"', () => {
    expect(parseCommand(['prod', '2027-01-15T18:30Z'])).toEqual({
      action: 'restore',
      time: new Date('2027-01-15T18:30:00Z'),
    });
    expect(parseCommand(['prod', 'confirm'])).toEqual({ action: 'confirm' });
  });

  it.each([
    [[]],
    [['prod']],
    [['dev', '2027-01-15T18:30Z']],
    [['dev', 'confirm']],
    [['prod', '2027-01-15T18:30']],
    [['prod', '2027-01-15T18:30+01:00']],
    [['prod', '2027-02-30T18:30Z']],
    [['prod', 'yesterday']],
    [['prod', 'confirm', 'x']],
  ])('refuses %j', (args) => {
    expect(() => parseCommand(args)).toThrow(/Usage/);
  });
});

describe('who may run it', () => {
  it.each<[string, Partial<Deps>]>([
    ['in CI', { env: { AWS_PROFILE: 'p', CI: 'true' } }],
    ['without a keyboard', { isTTY: false }],
    ['without a profile', { env: {} }],
  ])('refuses %s, and reaches nothing', async (_case, over) => {
    const t = world({}, {});
    await expect(runRestore(['prod', typed(AT)], { ...t.deps, ...over })).rejects.toThrow();
    expect(t.cloud.sent).toEqual([]);
  });
});

describe('the chosen time', () => {
  it.each([0, 1, 29, 30])('may be %i days ago', async (days) => {
    const at = new Date(Math.floor((NOW.getTime() - days * DAY) / 60_000) * 60_000);
    const t = world({}, {}, at);
    await t.run();
    expect(t.said()).toContain('Matches the chosen time');
  });

  it.each([
    ['31 days ago', new Date(NOW.getTime() - 31 * DAY), /30 days/],
    ['just over 30 days ago', new Date(NOW.getTime() - 30 * DAY - 120_000), /30 days/],
    ['in the future', new Date(NOW.getTime() + 120_000), /future/],
  ])('may not be %s', async (_case, at, message) => {
    const t = world({}, {});
    await expect(t.run(typed(at))).rejects.toThrow(message);
    expect(t.cloud.sent).toEqual([]);
  });

  it('may not be before the first release', async () => {
    const t = world({}, {});
    t.cloud.earliest.at = new Date(AT.getTime() + 60_000);
    await expect(t.run()).rejects.toThrow(/first release/);
    expect(t.cloud.sent.some(({ name }) => name === 'ExportTableToPointInTime')).toBe(false);
  });

  it('is shown in UTC and in the zone of the computer', async () => {
    const t = world({}, {});
    await t.run();
    expect(t.said()).toContain('2027-01-19T18:30Z');
    expect(t.said()).toMatch(/13:30.*EST/);
  });

  it('waits until the backup covers the present, then exports both times', async () => {
    const t = world({}, {});
    await t.run();
    const times = t.cloud.sent
      .filter(({ name }) => name === 'ExportTableToPointInTime')
      .map(({ input }) => (input.ExportTime as Date).toISOString());
    expect(times.sort()).toEqual(
      [AT, AT, new Date('2027-01-20T12:01:00Z'), new Date('2027-01-20T12:01:00Z')].map((one) =>
        one.toISOString(),
      ),
    );
    expect(t.cloud.now().getTime()).toBeGreaterThanOrEqual(Date.parse('2027-01-20T12:06:00Z'));
    expect(t.cloud.sent.some(({ name }) => name === 'Scan')).toBe(false);
  });
});

describe('what a restore writes', () => {
  const then = {
    people: [person('a'), person('gone'), count(0)],
    courses: [outline(1, ['t1', 'text']), text('t1', 'before')],
  };
  const now = {
    people: [person('a', { name: 'Changed' }), person('new'), count(0)],
    courses: [outline(2, ['t1', 'text'], ['t2', 'text']), text('t1', 'after'), text('t2', 'new')],
  };

  it('adds, changes, and removes items, and counts them first', async () => {
    const t = world(then, now);
    t.answers.give = 'yes';
    await t.run();
    const people = await t.items(PEOPLE);
    expect(people.get('PERSON#a PROFILE')).toEqual(person('a'));
    expect(people.get('PERSON#gone PROFILE')).toEqual(person('gone'));
    expect(people.has('PERSON#new PROFILE')).toBe(false);
    const courses = await t.items(COURSES);
    expect([...courses.keys()].sort()).toEqual([`${COURSE} OUTLINE`, `${COURSE} TEXT#t1`]);
    expect(courses.get(`${COURSE} TEXT#t1`)).toEqual(text('t1', 'before'));
    expect(t.said()).toMatch(/people: 1 to add, 1 to change, 1 to remove/);
    expect(t.said()).toMatch(/courses: 0 to add, 1 to change, 0 to remove/);
    expect(t.said()).toMatch(/texts: 0 to add, 1 to change, 1 to remove/);
    expect(t.said()).toMatch(/files: 0 to add, 0 to change, 0 to remove/);
    expect(t.said()).toContain('Matches the chosen time');
    expect(t.said()).toMatch(/took \d+ minutes/);
  });

  it('writes nothing until "prod" is typed', async () => {
    const t = world(then, now);
    t.answers.name = 'yes';
    await expect(t.run()).rejects.toThrow(/Nothing was changed/);
    expect(t.writes()).toEqual([]);
    expect(t.cloud.held('records/')).toEqual([]);
  });

  it('leaves everything with "expiresAt" alone, and does not count it', async () => {
    const session = (pk: string): Item => ({ pk: s(pk), sk: s('SESSION'), expiresAt: n(1) });
    const upload = { pk: s(COURSE), sk: s('UPLOAD#1'), expiresAt: n(1) };
    const t = world(
      { people: [session('PERSON#then'), { ...session('PERSON#both'), targetId: s('x') }] },
      { people: [session('PERSON#now'), session('PERSON#both')], courses: [upload] },
    );
    await t.run();
    expect(t.writes()).toEqual([]);
    expect(t.said()).toContain('Matches the chosen time');
  });

  it('writes an item only if it is as the export showed it, and reports one saved meanwhile', async () => {
    const t = world(then, now);
    t.answers.give = 'yes';
    const saved = text('t1', 'saved during the restore');
    t.cloud.hooks.before = async (name, input) => {
      if (name !== 'PutItem' && name !== 'DeleteItem') return;
      t.cloud.hooks.before = undefined;
      await t.backend.put(COURSES, saved, {});
      void input;
    };
    await t.run();
    expect((await t.items(COURSES)).get(`${COURSE} TEXT#t1`)).toEqual(saved);
    expect(t.said()).toMatch(/1 .*saved during the restore.*not overwritten/);
    expect(t.said()).not.toContain('Matches the chosen time');
    for (const { name, input } of t.writes()) {
      if (name === 'PutItem' || name === 'DeleteItem') {
        expect(input.ConditionExpression).toBeTruthy();
      }
    }
  });
});

describe('access that a restore would give back', () => {
  const cases: [string, Item, Item | undefined][] = [
    ['was approved and is not now', person('p'), person('p', { status: 'suspended' })],
    [
      'had a role that is missing now',
      person('p', { roles: ['guest', 'teacher'] }),
      person('p', { roles: ['guest'] }),
    ],
    [
      'was placed in a class and is not now',
      person('p', { placements: [['c1', 'y1']] }),
      person('p'),
    ],
    ['has no record now', person('p'), undefined],
  ];

  it.each(cases)('asks about a person who %s, default "no"', async (_case, was, is) => {
    const t = world({ people: [was] }, { people: is ? [is] : [] });
    t.answers.give = '';
    await t.run();
    const asked = t.questions.filter((question) => question.includes('Give this back'));
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain('Name p');
    expect(asked[0]).toContain('(yes/no)');
    expect(asked[0]).toMatch(/then.*approved/s);
    expect(t.questions.at(-1)).toContain('"prod"');
    const written = (await t.items(PEOPLE)).get('PERSON#p PROFILE');
    expect(written?.status?.S).toBe(is?.status?.S);
    expect(written?.roles).toEqual(is?.roles);
    expect(written?.placements).toEqual(is?.placements);
    expect(t.said()).not.toContain('Matches the chosen time');
    expect(t.said()).toMatch(/less access.*1/);
  });

  it.each(cases)('gives it back to one who %s, on "yes"', async (_case, was, is) => {
    const t = world({ people: [was] }, { people: is ? [is] : [] });
    t.answers.give = 'yes';
    await t.run();
    expect((await t.items(PEOPLE)).get('PERSON#p PROFILE')).toEqual(was);
    expect(t.said()).toContain('Matches the chosen time');
  });

  it('asks nothing about a person who only loses access, or whose name changes', async () => {
    const t = world(
      { people: [person('p', { status: 'suspended' }), person('q', { name: 'Old' })] },
      { people: [person('p'), person('q')] },
    );
    await t.run();
    expect(t.questions).toHaveLength(1);
  });

  it('gives the lesser of the two: the present status and place, the roles held at both', async () => {
    const t = world(
      {
        people: [
          person('p', {
            name: 'Old name',
            roles: ['student', 'teacher'],
            placements: [['c1', 'y1']],
          }),
        ],
      },
      {
        people: [
          person('p', { status: 'suspended', roles: ['teacher'], placements: [['c2', 'y1']] }),
        ],
      },
    );
    await t.run();
    expect((await t.items(PEOPLE)).get('PERSON#p PROFILE')).toEqual(
      person('p', {
        name: 'Old name',
        status: 'suspended',
        roles: ['teacher'],
        placements: [['c2', 'y1']],
      }),
    );
  });

  it('counts the administrators again when someone was withheld', async () => {
    const t = world(
      {
        people: [
          person('a', { roles: ['administrator'] }),
          person('b', { roles: ['administrator'] }),
          count(2),
        ],
      },
      { people: [person('a', { roles: ['administrator'] }), person('b'), count(1)] },
    );
    await t.run();
    expect((await t.items(PEOPLE)).get('COUNT#ADMIN COUNT')).toEqual(count(1));
  });

  it('keeps the number as at the chosen time when nobody was withheld', async () => {
    const t = world(
      { people: [person('a', { roles: ['administrator'] }), count(1)] },
      { people: [person('a'), count(0)] },
    );
    t.answers.give = 'yes';
    await t.run();
    expect((await t.items(PEOPLE)).get('COUNT#ADMIN COUNT')).toEqual(count(1));
  });
});

describe('a class half deleted at the chosen time', () => {
  it('comes back as it was, and the files it names but lacks are reported', async () => {
    const mark = { pk: s('LIST#CLASS'), sk: s('c1'), deleting: { M: { at: s('x') } } };
    const t = world(
      { people: [mark], courses: [outline(1, ['d1', 'document'], ['t1', 'text'])] },
      { people: [], courses: [] },
    );
    await t.run();
    expect((await t.items(PEOPLE)).get('LIST#CLASS c1')).toEqual(mark);
    expect(t.said()).toMatch(/names and are missing.*1/);
    expect(t.said()).not.toContain('Matches the chosen time');
  });

  it('looks for the pictures of texts too', async () => {
    const state = { courses: [text('t1', 'x', ['pic'])] };
    const t = world(state, state);
    await t.run();
    expect(t.said()).toMatch(/names and are missing.*1/);
  });
});

describe('files', () => {
  const setup = () => {
    const t = world(
      { courses: [outline(1, ['kept', 'document'], ['changed', 'document'])] },
      { courses: [outline(1, ['kept', 'document'], ['changed', 'document'])] },
    );
    t.cloud.addFile(file('kept'), 'same', BEFORE);
    t.cloud.addFile(file('changed'), 'old', BEFORE);
    t.cloud.addFile(file('changed'), 'newer', AFTER);
    t.cloud.addFile(file('removed-since'), 'was there', BEFORE);
    t.cloud.removeFile(file('removed-since'), AFTER);
    // Deleted before the chosen time, and put back later: it was not there then.
    t.cloud.addFile(file('was-deleted'), 'first', new Date(BEFORE.getTime() - DAY));
    t.cloud.removeFile(file('was-deleted'), BEFORE);
    t.cloud.addFile(file('was-deleted'), 'later', AFTER);
    t.cloud.addFile(file('added-since'), 'new', AFTER);
    return t;
  };

  it('makes the version of the chosen time current, and marks later files as deleted', async () => {
    const t = setup();
    await t.run();
    expect(t.cloud.file(file('kept'))).toBe('same');
    expect(t.cloud.versions(file('kept'))).toBe(1);
    expect(t.cloud.file(file('changed'))).toBe('old');
    expect(t.cloud.file(file('removed-since'))).toBe('was there');
    expect(t.cloud.file(file('was-deleted'))).toBeUndefined();
    expect(t.cloud.file(file('added-since'))).toBeUndefined();
    // Nothing is destroyed: the history only grows.
    expect(t.cloud.versions(file('added-since'))).toBe(2);
    expect(t.said()).toMatch(/files: 1 to add, 1 to change, 2 to remove/);
    expect(t.said()).toContain('Matches the chosen time');
    for (const { input } of t.writes()) expect(input).not.toHaveProperty('VersionId');
  });

  it('brings files back before the items that name them, and deletes marks last', async () => {
    const t = setup();
    t.backend.set(COURSES, []);
    await t.run();
    const order = t.writes().map(({ name }) => name);
    expect(order.lastIndexOf('CopyObject')).toBeLessThan(order.indexOf('PutItem'));
    expect(order.lastIndexOf('PutItem')).toBeLessThan(order.indexOf('DeleteObject'));
  });
});

describe('the recovery bucket', () => {
  const then = { people: [person('a', { name: 'Ada Example' })] };
  const now = { people: [person('a', { name: 'Ada Example', status: 'suspended' })] };

  it('is written only under exports/ and records/, with times and IDs as names', async () => {
    const t = world(then, now);
    await t.run();
    const names = t.cloud.sent.flatMap(({ name, input }) => {
      if (name === 'ExportTableToPointInTime') {
        expect(input.S3Bucket).toBe(RECOVERY);
        expect(String(input.S3Prefix)).toMatch(/^exports\/\d{4}-\d\d-\d\dT\d\d-\d\dZ$/);
        return [];
      }
      return input.Bucket === RECOVERY && (name === 'PutObject' || name === 'DeleteObject')
        ? [String(input.Key)]
        : [];
    });
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) expect(name).toMatch(/^records\/\d{4}-\d\d-\d\dT\d\d-\d\dZ\.json$/);
    for (const { key } of t.cloud.held('')) {
      expect(key).toMatch(
        /^(records\/[\dTZ-]+\.json|exports\/[\dTZ-]+\/AWSDynamoDB\/\d{8}-export\/[\w./-]+)$/,
      );
    }
  });

  it('keeps a record that holds only times and counts', async () => {
    const t = world(then, now);
    await t.run();
    const [record] = t.cloud.held('records/');
    const leaves: unknown[] = [];
    const walk = (value: unknown) =>
      typeof value === 'object' && value ? Object.values(value).forEach(walk) : leaves.push(value);
    walk(JSON.parse(record!.text));
    expect(leaves.length).toBeGreaterThan(5);
    for (const leaf of leaves) {
      if (typeof leaf !== 'number') expect(leaf).toMatch(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/);
    }
    expect(record!.text).not.toMatch(/Ada|example|PERSON/);
  });

  it('gives the way back and the last day it works, and keeps it for a second run', async () => {
    const t = world(then, now);
    t.cloud.hooks.before = async (name) => {
      if (name === 'PutItem') throw new Error('stopped');
    };
    t.answers.give = 'yes';
    await expect(t.run()).rejects.toThrow(/stopped/);
    t.cloud.hooks.before = undefined;
    t.cloud.advance(2 * 60 * 60 * 1000);
    await t.run();
    expect(t.said()).toContain('npm run restore -- prod 2027-01-20T12:01Z');
    expect(t.said()).toContain('2027-02-19');
    expect(t.said()).toContain('Matches the chosen time');
  });

  it('takes a new way back once a restore is finished', async () => {
    const t = world(then, now);
    t.answers.give = 'yes';
    await t.run();
    t.cloud.advance(2 * 60 * 60 * 1000);
    t.backend.set(PEOPLE, now.people);
    t.lines.length = 0;
    await t.run();
    expect(t.said()).not.toContain('2027-01-20T12:01Z');
  });
});

describe('confirm', () => {
  const then = { people: [person('a')] };
  const now = { people: [] };

  it('deletes the exports, after "prod", and leaves the records', async () => {
    const t = world(then, now);
    t.answers.give = 'yes';
    await t.run();
    expect(t.cloud.held('exports/').length).toBeGreaterThan(0);
    t.questions.length = 0;
    await runRestore(['prod', 'confirm'], t.deps);
    expect(t.questions).toHaveLength(1);
    expect(t.questions[0]).toContain('"prod"');
    expect(t.cloud.held('exports/')).toEqual([]);
    expect(t.cloud.held('records/')).toHaveLength(1);
  });

  it('deletes nothing without the name', async () => {
    const t = world(then, now);
    await t.run();
    const before = t.cloud.held('exports/').length;
    t.answers.name = 'no';
    await expect(runRestore(['prod', 'confirm'], t.deps)).rejects.toThrow(/Nothing was changed/);
    expect(t.cloud.held('exports/')).toHaveLength(before);
  });
});

// docs/specs/015-open-sign-up, research: a person who was deleted must not come back in part.
describe('a person who gets no record', () => {
  const change = (id: string, at: string): Item => ({
    pk: s(`PERSON#${id}`),
    sk: s(`CHANGE#${at}#1`),
    actor: s(id),
  });
  const mark = (hash: string, userId: string): Item => ({
    pk: s(`ADDRESS#${hash}`),
    sk: s('RESERVED'),
    userId: s(userId),
  });
  const history = change('p', '2027-01-01T00:00:00.000Z');
  const then = { people: [person('p'), history, mark('h', 'p')] };
  const lines = (t: ReturnType<typeof world>) =>
    t.said().split('With your answers, the restore makes these changes:')[1];

  it('brings back no history and no reserved address after a "no"', async () => {
    const t = world(then, {});
    await t.run();
    expect([...(await t.items(PEOPLE)).keys()]).toEqual([]);
    expect(lines(t)).toMatch(/people: 0 to add, 0 to change, 0 to remove/);
    expect(lines(t)).toMatch(/other records: 0 to add, 0 to change, 0 to remove/);
    // Only the person is reported: nothing is said to differ.
    expect(t.said()).toMatch(/less access.*1/);
    expect(t.said()).not.toMatch(/differ$/m);
    const record = JSON.parse(t.cloud.held('records/')[0]!.text) as {
      changes: Record<string, unknown>;
    };
    expect(record.changes).toEqual({});
  });

  it('brings all of it back after a "yes"', async () => {
    const t = world(then, {});
    t.answers.give = 'yes';
    await t.run();
    expect([...(await t.items(PEOPLE)).keys()].sort()).toEqual([
      'ADDRESS#h RESERVED',
      'PERSON#p CHANGE#2027-01-01T00:00:00.000Z#1',
      'PERSON#p PROFILE',
    ]);
    expect(t.said()).toMatch(/people: 1 to add/);
    expect(t.said()).toMatch(/other records: 2 to add/);
    expect(t.said()).toContain('Matches the chosen time');
  });

  it('removes the record, history, and mark of a person who joined since', async () => {
    const t = world(
      {},
      {
        people: [person('later'), change('later', '2027-01-20T00:00:00.000Z'), mark('h', 'later')],
      },
    );
    await t.run();
    expect([...(await t.items(PEOPLE)).keys()]).toEqual([]);
    expect(t.said()).toContain('Matches the chosen time');
  });

  it('removes the mark when neither holder of it gets a record', async () => {
    const t = world(then, { people: [person('later'), mark('h', 'later')] });
    await t.run();
    expect([...(await t.items(PEOPLE)).keys()]).toEqual([]);
  });

  it('leaves the mark of a holder now who has a record then too', async () => {
    const t = world(
      { people: [...then.people, person('later')] },
      { people: [person('later'), mark('h', 'later')] },
    );
    await t.run();
    expect((await t.items(PEOPLE)).get('ADDRESS#h RESERVED')).toEqual(mark('h', 'later'));
    expect((await t.items(PEOPLE)).has('PERSON#p PROFILE')).toBe(false);
  });

  it('brings back nothing kept for someone who had no record then', async () => {
    const t = world({ people: [history, mark('h', 'p')] }, {});
    await t.run();
    expect(t.writes()).toEqual([]);
    expect(t.said()).toContain('Matches the chosen time');
  });

  it('keeps the history of a person who gets less, but still a record', async () => {
    const t = world(then, { people: [person('p', { status: 'suspended' })] });
    await t.run();
    expect((await t.items(PEOPLE)).has('PERSON#p CHANGE#2027-01-01T00:00:00.000Z#1')).toBe(true);
    expect((await t.items(PEOPLE)).has('ADDRESS#h RESERVED')).toBe(true);
  });

  const completions = (id: string, ...classes: string[]): Item => ({
    pk: s(`PERSON#${id}`),
    sk: s('COMPLETIONS'),
    completions: { L: classes.map((name) => ({ M: { className: s(name) } })) },
  });

  it('brings completions back for someone with a record, as at the chosen time', async () => {
    const t = world(
      { people: [person('p'), completions('p', 'Old', 'Older')] },
      { people: [person('p'), completions('p')] },
    );
    await t.run();
    expect((await t.items(PEOPLE)).get('PERSON#p COMPLETIONS')).toEqual(
      completions('p', 'Old', 'Older'),
    );
    expect(t.said()).toMatch(/completions: 0 to add, 1 to change, 0 to remove/);
  });

  it('brings no completions back after a "no", and removes those there now', async () => {
    const t = world(
      { people: [person('p'), completions('p', 'Old')] },
      { people: [completions('p', 'Since')] },
    );
    await t.run();
    expect([...(await t.items(PEOPLE)).keys()]).toEqual([]);
    expect(t.said()).toMatch(/completions: 0 to add, 0 to change, 1 to remove/);
  });

  // Whatever its kind, a later one included: without a record nobody keeps anything.
  it.each(['COMPLETIONS', 'SOMETHING#new'])(
    'keeps no "%s" of someone who had no record then',
    async (sk) => {
      const left: Item = { pk: s('PERSON#p'), sk: s(sk) };
      const t = world({ people: [left] }, { people: [left, person('p')] });
      await t.run();
      expect([...(await t.items(PEOPLE)).keys()]).toEqual([]);
    },
  );

  it('says what to run next', async () => {
    const t = world({}, {});
    await t.run();
    expect(t.lines.at(-1)).toContain(
      'Next: npm run people -- prod without-account, then: npm run people -- prod import',
    );
  });
});

// docs/specs/023-account-and-navigation/contracts/pictures.md "Restoring".
describe('pictures', () => {
  const at = (id: string) => pictureKey(id);
  const pictured = (id: string, over: Who = {}): Item => ({
    ...person(id, over),
    picture: s('2027-01-01T00:00:00.000Z'),
  });
  const record = async (t: ReturnType<typeof world>, id: string) =>
    (await t.items(PEOPLE)).get(`PERSON#${id} PROFILE`);

  it('gives back the picture of the chosen time for one added, replaced, or removed since', async () => {
    const t = world(
      { people: [person('added'), pictured('replaced'), pictured('removed')] },
      { people: [pictured('added'), pictured('replaced'), person('removed')] },
    );
    t.cloud.addFile(at('added'), 'new', AFTER);
    t.cloud.addFile(at('replaced'), 'first', BEFORE);
    t.cloud.addFile(at('replaced'), 'second', AFTER);
    t.cloud.addFile(at('removed'), 'mine', BEFORE);
    t.cloud.removeFile(at('removed'), AFTER);
    await t.run();
    expect(t.cloud.file(at('added'))).toBeUndefined();
    expect(t.cloud.file(at('replaced'))).toBe('first');
    expect(t.cloud.file(at('removed'))).toBe('mine');
    expect(await record(t, 'added')).toEqual(person('added'));
    expect(await record(t, 'removed')).toEqual(pictured('removed'));
    expect(t.said()).toMatch(/pictures: 1 to add, 1 to change, 1 to remove/);
    expect(t.said()).toMatch(/files: 0 to add, 0 to change, 0 to remove/);
    expect(t.said()).toContain('Matches the chosen time');
    // Each object is copied within its own bucket, before the records that name it.
    for (const { name, input } of t.writes()) {
      if (name === 'CopyObject') {
        expect(input.Bucket).toBe(SHARED);
        expect(String(input.CopySource).startsWith(`${SHARED}/people/`)).toBe(true);
      }
    }
    const order = t.writes().map(({ name }) => name);
    expect(order.lastIndexOf('CopyObject')).toBeLessThan(order.indexOf('PutItem'));
    expect(order.lastIndexOf('PutItem')).toBeLessThan(order.indexOf('DeleteObject'));
  });

  it('brings none back without a record, and removes the one there is now', async () => {
    const t = world({}, { people: [pictured('later')] });
    t.cloud.addFile(at('later'), 'face', AFTER);
    // Nobody's: no record at either time.
    t.cloud.addFile(at('nobody'), 'stray', BEFORE);
    await t.run();
    expect([...(await t.items(PEOPLE)).keys()]).toEqual([]);
    expect(t.cloud.file(at('later'))).toBeUndefined();
    expect(t.cloud.file(at('nobody'))).toBeUndefined();
    expect(t.said()).toContain('Matches the chosen time');
  });

  it('writes a record without "picture" when the object was not there then, also run twice', async () => {
    const t = world({ people: [pictured('p')] }, { people: [pictured('p')] });
    t.cloud.addFile(at('p'), 'made since', AFTER);
    for (const run of ['first', 'second']) {
      t.lines.length = 0;
      await t.run();
      expect(await record(t, 'p'), `${run} run`).toEqual(person('p'));
      expect(t.cloud.file(at('p'))).toBeUndefined();
      expect(t.said()).toMatch(/pictures that were not there then.*: 1/);
      expect(t.said()).not.toContain('Matches the chosen time');
      expect(t.said()).not.toMatch(/differ$/m);
    }
  });

  it('gives no picture to someone whom a "no" leaves without a record', async () => {
    const t = world({ people: [pictured('p')] }, {});
    t.cloud.addFile(at('p'), 'face', BEFORE);
    t.cloud.removeFile(at('p'), AFTER);
    await t.run();
    expect(t.cloud.file(at('p'))).toBeUndefined();
    expect(t.writes()).toEqual([]);
  });

  it('gives it back after a "yes", and also to someone who gets less access back', async () => {
    for (const [give, is] of [
      ['yes', undefined],
      ['no', person('p', { status: 'suspended' })],
    ] as const) {
      const t = world({ people: [pictured('p')] }, { people: is ? [is] : [] });
      t.answers.give = give;
      t.cloud.addFile(at('p'), 'face', BEFORE);
      t.cloud.removeFile(at('p'), AFTER);
      await t.run();
      expect(t.cloud.file(at('p'))).toBe('face');
      expect((await record(t, 'p'))?.picture).toEqual(pictured('p').picture);
    }
  });

  it('works without the bucket while no record names a picture', async () => {
    const t = world({ people: [person('p', { name: 'Old' })] }, { people: [person('p')] });
    t.cloud.shared.there = false;
    await t.run();
    expect(await record(t, 'p')).toEqual(person('p', { name: 'Old' }));
    expect(t.said()).toMatch(/pictures: 0 to add, 0 to change, 0 to remove/);
    expect(t.said()).toContain('Matches the chosen time');
    const versions = t.cloud.sent.filter(({ name }) => name === 'ListObjectVersions');
    expect(versions.every(({ input }) => input.Bucket === FILES)).toBe(true);
  });

  it.each(['then', 'now'])(
    'stops without the bucket when a record names a picture %s',
    async (when) => {
      const t = world(
        { people: [when === 'then' ? pictured('p') : person('p')] },
        { people: [when === 'now' ? pictured('p') : person('p')] },
      );
      t.cloud.shared.there = false;
      await expect(t.run()).rejects.toThrow(/names a picture.*Nothing was changed/);
      expect(t.writes()).toEqual([]);
      expect(t.cloud.held('records/')).toEqual([]);
    },
  );
});

// docs/specs/023-account-and-navigation, plan D14: a restore never shows staff a private link.
describe('links', () => {
  const links = (shown: boolean, ...names: string[]): Item => ({
    pk: s('PERSON#p'),
    sk: s('LINKS'),
    links: { M: Object.fromEntries(names.map((name) => [name, s(`https://${name}.com/x`)])) },
    private: { BOOL: !shown },
    version: n(1),
  });
  /** As the privacy box makes it before any link is saved: no links, at version 0. */
  const untouched = (shown: boolean): Item => ({ ...links(shown), version: n(0) });
  const restored = async (then: Item[], now: Item[]) => {
    const t = world({ people: [person('p'), ...then] }, { people: [person('p'), ...now] });
    await t.run();
    return { t, item: (await t.items(PEOPLE)).get('PERSON#p LINKS') };
  };
  const kept = /links stay "Only you".*: 1/;

  it('come back as they were for someone who shows them now', async () => {
    const { t, item } = await restored([links(true, 'x')], [links(true, 'facebook')]);
    expect(item).toEqual(links(true, 'x'));
    expect(t.said()).toMatch(/links: 0 to add, 1 to change, 0 to remove/);
    expect(t.said()).toContain('Matches the chosen time');
    expect(t.said()).not.toMatch(kept);
  });

  it.each<[string, Item[]]>([
    ['private now', [links(false, 'facebook')]],
    ['without an item now', []],
  ])('stay private when they are %s and were not then, also run twice', async (_case, now) => {
    const { t, item } = await restored([links(true, 'x')], now);
    expect(item).toEqual(links(false, 'x'));
    expect(t.said()).toMatch(kept);
    expect(t.said()).not.toContain('Matches the chosen time');
    t.lines.length = 0;
    await t.run();
    expect((await t.items(PEOPLE)).get('PERSON#p LINKS')).toEqual(links(false, 'x'));
    expect(t.said()).toMatch(kept);
  });

  it('that were private then come back private', async () => {
    const { t, item } = await restored([links(false, 'x')], [links(true, 'x')]);
    expect(item).toEqual(links(false, 'x'));
    expect(t.said()).toContain('Matches the chosen time');
  });

  it('of version 0 come back as they were for someone who shows them now', async () => {
    const { t, item } = await restored([untouched(true)], [links(true, 'x')]);
    expect(item).toEqual(untouched(true));
    expect(t.said()).toContain('Matches the chosen time');
  });

  it.each<[string, Item[]]>([
    ['private now', [links(false, 'x')]],
    ['without an item now', []],
  ])('of version 0, shared then and %s, come back private', async (_case, now) => {
    const { t, item } = await restored([untouched(true)], now);
    expect(item).toEqual(untouched(false));
    expect(t.said()).toMatch(kept);
  });

  it.each<[string, Item[]]>([
    ['there was no item then', []],
    ['they were shared then', [links(true, 'facebook')]],
    ['they were private then', [links(false, 'facebook')]],
  ])('of version 0, private now, show staff nothing when %s', async (_case, then) => {
    const { item } = await restored(then, [untouched(false)]);
    // No item means private too.
    expect(item).toEqual(then.length ? links(false, 'facebook') : undefined);
  });

  it('are removed when they were not there then', async () => {
    const { item } = await restored([], [links(true, 'x')]);
    expect(item).toBeUndefined();
  });
});

describe('people in built classes (spec 024)', () => {
  const OFFERING: Item = { pk: s('LIST#OFFERING'), sk: s('o1'), version: n(1) };
  const sides = (userId: string, as: string, offeringId = 'o1'): [Item, Item] => {
    const kept = { as: s(as), addedBy: s('admin') };
    return [
      { pk: s(`PERSON#${userId}`), sk: s(`OFFERING#${offeringId}`), ...kept },
      { pk: s(`OFFERING#${offeringId}`), sk: s(`MEMBER#${userId}`), ...kept },
    ];
  };

  /** What is under the person and under the class, which must say the same. */
  async function attached(t: ReturnType<typeof world>, userId: string) {
    const items = await t.items(PEOPLE);
    const person = items.get(`PERSON#${userId} OFFERING#o1`);
    const member = items.get(`OFFERING#o1 MEMBER#${userId}`);
    expect(person?.as?.S).toEqual(member?.as?.S);
    return person?.as?.S;
  }

  /** Every write of a side is one transaction with the other. */
  function neverAlone(t: ReturnType<typeof world>) {
    for (const { name, input } of t.cloud.sent) {
      if (name !== 'PutItem' && name !== 'DeleteItem') continue;
      const key = (input.Item ?? input.Key) as Item;
      expect(key.sk?.S).not.toMatch(/^(OFFERING#|MEMBER#)/);
    }
  }

  const a = person('a', { roles: ['student', 'teacher'] });

  it('asks about a person who would be in a class again, and gives it on "yes"', async () => {
    const t = world(
      { people: [a, OFFERING, ...sides('a', 'teacher'), count(0)] },
      { people: [a, OFFERING, count(0)] },
    );
    t.answers.give = 'yes';
    await t.run();
    expect(t.questions[0]).toContain('built classes: 1');
    expect(await attached(t, 'a')).toBe('teacher');
    expect(t.said()).toMatch(/class memberships: 1 to add, 0 to change, 0 to remove/);
    expect(t.said()).toContain('Matches the chosen time');
    neverAlone(t);
  });

  it('gives no class back on "no"', async () => {
    const t = world(
      { people: [a, OFFERING, ...sides('a', 'student'), count(0)] },
      { people: [a, OFFERING, count(0)] },
    );
    await t.run();
    expect(await attached(t, 'a')).toBeUndefined();
    expect(t.said()).toContain('people with less access than they had then: 1');
  });

  it('keeps on "no" the classes of now that the roles left allow', async () => {
    const then = person('a', { roles: ['teacher'] });
    const now = person('a', { roles: ['teacher', 'student'], status: 'suspended' });
    const other: Item = { pk: s('LIST#OFFERING'), sk: s('o2'), version: n(1) };
    const t = world(
      { people: [then, OFFERING, other, ...sides('a', 'student', 'o2'), count(0)] },
      // Teaching one class, which they keep, and studying another, whose role is not left.
      {
        people: [
          now,
          OFFERING,
          other,
          ...sides('a', 'teacher'),
          ...sides('a', 'student', 'o2'),
          count(0),
        ],
      },
    );
    await t.run();
    expect(await attached(t, 'a')).toBe('teacher');
    const items = await t.items(PEOPLE);
    expect(items.has('PERSON#a OFFERING#o2')).toBe(false);
    expect(items.has('OFFERING#o2 MEMBER#a')).toBe(false);
    neverAlone(t);
  });

  it('removes a class joined since the chosen time, asking nothing', async () => {
    const t = world(
      { people: [a, OFFERING, count(0)] },
      { people: [a, OFFERING, ...sides('a', 'student'), count(0)] },
    );
    await t.run();
    expect(t.questions.some((one) => one.includes('Give this back'))).toBe(false);
    expect(await attached(t, 'a')).toBeUndefined();
    neverAlone(t);
  });

  it('leaves no class for someone who gets no record', async () => {
    const t = world(
      { people: [a, OFFERING, ...sides('a', 'student'), count(0)] },
      { people: [OFFERING, count(0)] },
    );
    await t.run();
    expect(await attached(t, 'a')).toBeUndefined();
  });

  it('leaves no place in a class that will not be there', async () => {
    const t = world(
      { people: [a, count(0)] },
      // The class and the place were both made since, and "no" keeps only what still exists.
      { people: [a, OFFERING, ...sides('a', 'student'), count(0)] },
    );
    await t.run();
    expect(await attached(t, 'a')).toBeUndefined();
    expect((await t.items(PEOPLE)).has('LIST#OFFERING o1')).toBe(false);
  });

  it('restores the class, its terms and groups, and the switch as records', async () => {
    const records: Item[] = [
      OFFERING,
      { pk: s('LIST#TERM'), sk: s('t1'), name: s('Fall 2027') },
      { pk: s('LIST#GROUP'), sk: s('g1'), name: s('A') },
      { pk: s('SETTING#MOVE'), sk: s('MOVE'), state: s('moved') },
    ];
    const t = world({ people: [...records, count(0)] }, { people: [count(0)] });
    await t.run();
    const items = await t.items(PEOPLE);
    expect(items.get('SETTING#MOVE MOVE')?.state?.S).toBe('moved');
    expect(items.size).toBe(5);
    expect(t.said()).toMatch(/other records: 4 to add/);
  });

  it('does not write one side alone when one is saved meanwhile', async () => {
    const t = world(
      { people: [a, OFFERING, ...sides('a', 'teacher'), count(0)] },
      { people: [a, OFFERING, ...sides('a', 'student'), count(0)] },
    );
    t.answers.give = 'yes';
    const [person1, member1] = sides('a', 'student', 'o1');
    t.cloud.hooks.before = async (name) => {
      if (name !== 'TransactWriteItems') return;
      t.cloud.hooks.before = undefined;
      // Someone changes the side under the class just before the write.
      await t.backend.put(PEOPLE, { ...member1, addedBy: s('other') }, {});
    };
    await t.run();
    const items = await t.items(PEOPLE);
    expect(items.get('PERSON#a OFFERING#o1')).toEqual(person1);
    expect(t.said()).toContain('saved during the restore');
  });

  it('counts and names the files of a built class', async () => {
    const outlineOfClass = { ...outline(1, ['d1', 'document']), pk: s('COURSE#o1') };
    const t = world({ courses: [outlineOfClass] }, { courses: [outlineOfClass] });
    t.cloud.addFile('files/o1/d1', 'doc', BEFORE);
    await t.run();
    expect(t.said()).toContain('Matches the chosen time');
    t.cloud.removeFile('files/o1/d1', AT);
    t.lines.length = 0;
    await t.run();
    expect(t.said()).toContain('files that a course names and are missing: 1');
  });
});
