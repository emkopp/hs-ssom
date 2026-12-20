// The made-up people and class of the browser tests.
import type { Role } from '../../packages/shared/src/index.ts';
import type { Person } from '../../apps/api/src/data/people.ts';

const id = (end: string) => `019a0000-0000-4000-8000-${end.padStart(12, '0')}`;

export const CLASS = id('c');
export const YEAR = id('d');
export const CLASS_NAME = 'Foundations';
export const YEAR_NAME = 'Year 1';
export const WEEK_ONE = id('a1');
const NOTES = id('b1');

const person = (end: string, role: Role): Person => ({
  userId: id(end),
  email: `${role}@example.com`,
  status: 'approved',
  roles: [role],
  placements: [{ classId: CLASS, yearId: YEAR }],
  createdAt: '2026-12-01T12:00:00.000Z',
  version: 1,
});

export const PEOPLE = [
  { token: 'teacher', person: person('1', 'teacher') },
  { token: 'student', person: person('2', 'student') },
];

/** A course saved before weeks could be opened, as spec 005 stored it. */
export const TABLE_ITEMS = [
  {
    pk: `COURSE#${CLASS}#${YEAR}`,
    sk: 'OUTLINE',
    version: 1,
    sections: [
      { id: WEEK_ONE, title: 'Week 1', items: [{ id: NOTES, kind: 'text', title: 'Welcome' }] },
    ],
  },
  {
    pk: `COURSE#${CLASS}#${YEAR}`,
    sk: `TEXT#${NOTES}`,
    version: 1,
    body: JSON.stringify({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Start with the reading.' }] },
      ],
    }),
  },
];
