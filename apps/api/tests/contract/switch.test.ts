// The three states of the move's switch, as the old course routes and "/api/me" see them
// (docs/specs/024-class-builder/contracts/api.md, "The Switch"). Placement changes are in
// admin-class-people.test.ts.
import {
  courseListSchema,
  courseSchema,
  errorBodySchema,
  meSchema,
  type MoveState,
} from '@hs-ssom/shared';
import { describe, expect, it, vi } from 'vitest';
import type { CourseStore } from '../../src/data/courses.ts';
import type { PeopleStore, Person } from '../../src/data/people.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics } from '../../src/lib/metrics.ts';
import { createCoursesApp } from '../../src/routes/courses/app.ts';
import { createMeApp } from '../../src/routes/me/app.ts';
import { noClasses } from '../support/offerings.ts';
import { noProfile } from '../support/profile.ts';

const CALLER = '019a0000-0000-4000-8000-000000000001';
const CLASS = '019a0000-0000-4000-8000-00000000000c';
const YEAR = '019a0000-0000-4000-8000-00000000000d';
const ID = '019a0000-0000-4000-8000-0000000000b1';
const COURSE = `/api/courses/${CLASS}/${YEAR}`;

const teacher: Person = {
  userId: CALLER,
  email: 'caller@example.com',
  status: 'approved',
  roles: ['teacher'],
  placements: [{ classId: CLASS, yearId: YEAR }],
  createdAt: '2026-12-08T12:00:00.000Z',
  version: 1,
};

const common = {
  authenticate: () => ({ userId: CALLER }),
  metrics: createMetrics({ environment: 'test', write: () => undefined }),
  loggerFor: (correlationId: string) =>
    createLogger({ functionName: 'test', correlationId, write: () => undefined }),
};

function courses(move: MoveState) {
  const classes = noClasses();
  classes.offerings.move.mockResolvedValue(move);
  const store = {
    outline: vi.fn<CourseStore['outline']>(async () => ({
      version: 1,
      thisWeek: null,
      syllabusOpen: true,
      every: 'week' as const,
      sections: [],
    })),
    saveOutline: vi.fn<CourseStore['saveOutline']>(),
    syllabus: vi.fn<CourseStore['syllabus']>(async () => undefined),
    pictureLinks: vi.fn<CourseStore['pictureLinks']>(async () => ({})),
  };
  const app = createCoursesApp({
    ...common,
    ...classes,
    store: store as unknown as CourseStore,
    people: {
      get: async () => teacher,
      session: async () => undefined,
      entries: async (kind: string) => [
        { id: kind === 'class' ? CLASS : YEAR, name: kind, retired: false },
      ],
    } as unknown as PeopleStore,
  });
  return { app, store };
}

const WRITES: [string, string][] = [
  ['PUT', COURSE],
  ['PUT', `${COURSE}/syllabus`],
  ['POST', `${COURSE}/pictures`],
  ['POST', `${COURSE}/sections/${ID}/texts`],
  ['PUT', `${COURSE}/texts/${ID}`],
  ['POST', `${COURSE}/sections/${ID}/uploads`],
  ['POST', `${COURSE}/sections/${ID}/documents`],
];
const READS = [
  COURSE,
  `${COURSE}/syllabus`,
  `${COURSE}/sections/${ID}`,
  `${COURSE}/texts/${ID}`,
  `${COURSE}/documents/${ID}/link?as=view`,
];

const codeOf = async (response: Response) =>
  errorBodySchema.parse(await response.json()).error.code;

describe('the old courses', () => {
  const list = async (move: MoveState) => {
    const response = await courses(move).app.request('/api/courses?teaching=true');
    return courseListSchema.parse(await response.json()).courses;
  };

  it('are as before while nothing has moved', async () => {
    expect(await list('none')).toMatchObject([{ classId: CLASS, mayEdit: true }]);
    const response = await courses('none').app.request(`${COURSE}?teaching=true`);
    expect(courseSchema.parse(await response.json()).mayEdit).toBe(true);
  });

  it('can be read but not changed while moving', async () => {
    expect(await list('moving')).toMatchObject([{ classId: CLASS, mayEdit: false }]);
    const t = courses('moving');
    const response = await t.app.request(`${COURSE}?teaching=true`);
    expect(courseSchema.parse(await response.json()).mayEdit).toBe(false);
    for (const [method, path] of WRITES) {
      const refused = await t.app.request(path, { method });
      expect([path, refused.status]).toEqual([path, 409]);
      expect(await codeOf(refused)).toBe('courses_moving');
    }
    expect(t.store.saveOutline).not.toHaveBeenCalled();
  });

  it('are gone once moved', async () => {
    expect(await list('moved')).toEqual([]);
    const t = courses('moved');
    for (const path of READS) {
      expect([path, (await t.app.request(path)).status]).toEqual([path, 404]);
    }
    for (const [method, path] of WRITES) {
      expect([path, (await t.app.request(path, { method })).status]).toEqual([path, 404]);
    }
    expect(t.store.outline).not.toHaveBeenCalled();
  });
});

describe('"/api/me"', () => {
  it.each([
    ['none', 1],
    ['moving', 1],
    ['moved', 0],
  ] as const)('gives %s placements', async (move, count) => {
    const classes = noClasses();
    classes.offerings.move.mockResolvedValue(move);
    const app = createMeApp({
      ...common,
      ...classes,
      ...noProfile(),
      store: {
        get: async () => teacher,
        session: async () => undefined,
        completions: async () => [],
        entry: async (_kind: string, id: string) => ({ id, name: 'x', retired: false }),
        setName: async () => teacher,
      },
    });
    const response = await app.request('/api/me');
    expect(meSchema.parse(await response.json()).placements).toHaveLength(count);
  });
});
