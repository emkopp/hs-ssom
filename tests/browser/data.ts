// The made-up people and class of the browser tests.
import type { Role } from '../../packages/shared/src/index.ts';
import type { Person } from '../../apps/api/src/data/people.ts';

const id = (end: string) => `019a0000-0000-4000-8000-${end.padStart(12, '0')}`;

export const CLASS = id('c');
export const YEAR = id('d');
export const CLASS_NAME = 'Foundations';
export const YEAR_NAME = 'Year 1';
export const WEEK_ONE = id('a1');
/** A second class, with nobody in it. */
export const OLD_CLASS = id('e');
export const OLD_CLASS_NAME = 'Pilot';
/** The one text of the first week. */
export const TEXT_ID = id('b1');

const person = (
  end: string,
  role: Role,
  placed = true,
  status: Person['status'] = 'approved',
): Person => ({
  userId: id(end),
  email: `${status === 'approved' ? role : status}@example.com`,
  status,
  roles: [role],
  placements: placed ? [{ classId: CLASS, yearId: YEAR }] : [],
  createdAt: '2026-12-01T12:00:00.000Z',
  version: 1,
});

export const PEOPLE = [
  { token: 'teacher', person: person('1', 'teacher') },
  { token: 'student', person: person('2', 'student') },
  { token: 'administrator', person: person('3', 'administrator', false) },
  { token: 'guest', person: person('4', 'guest', false) },
  { token: 'support', person: person('5', 'support', false) },
  { token: 'waiting', person: person('6', 'guest', false, 'waiting') },
];

/**
 * The people, the lists, and two courses. The first was saved before weeks could be opened, as
 * spec 005 stored it.
 */
export const TABLE_ITEMS = [
  ...PEOPLE.map((one) => ({ pk: `PERSON#${one.person.userId}`, sk: 'PROFILE', ...one.person })),
  { pk: 'LIST#CLASS', sk: CLASS, name: CLASS_NAME, retired: false },
  { pk: 'LIST#CLASS', sk: OLD_CLASS, name: OLD_CLASS_NAME, retired: false },
  { pk: 'LIST#YEAR', sk: YEAR, name: YEAR_NAME, order: 1, retired: false },
  {
    pk: `COURSE#${OLD_CLASS}#${YEAR}`,
    sk: 'OUTLINE',
    version: 1,
    sections: [{ id: id('a2'), title: 'Week 1', items: [] }],
  },
  { pk: `COURSE#${OLD_CLASS}#${YEAR}`, sk: 'SYLLABUS', version: 1, body: '{"type":"doc"}' },
  {
    pk: `COURSE#${CLASS}#${YEAR}`,
    sk: 'OUTLINE',
    version: 1,
    sections: [
      { id: WEEK_ONE, title: 'Week 1', items: [{ id: TEXT_ID, kind: 'text', title: 'Welcome' }] },
    ],
  },
  {
    pk: `COURSE#${CLASS}#${YEAR}`,
    sk: `TEXT#${TEXT_ID}`,
    version: 1,
    body: JSON.stringify({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Start with the reading.' }] },
      ],
    }),
  },
];
