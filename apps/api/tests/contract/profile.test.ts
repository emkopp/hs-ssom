// Contract tests for links and the picture (docs/specs/023-account-and-navigation,
// contracts/pictures.md, FR-009, FR-011, FR-017, FR-029): who is answered what, what a request
// may hold, and what is never logged. Who may call which route at all is in
// access-matrix.test.ts, and what is kept is in integration/profile.test.ts.
import {
  meSchema,
  PROFILE_PICTURE_MAX_BYTES,
  type Role,
  type Status,
  STATUSES,
} from '@hs-ssom/shared';
import { describe, expect, it } from 'vitest';
import type { PeopleStore, Person, SupportSession } from '../../src/data/people.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics } from '../../src/lib/metrics.ts';
import { createMeApp } from '../../src/routes/me/app.ts';
import { noClasses } from '../support/offerings.ts';
import { DETAILS, jpeg } from '../support/jpeg.ts';
import { noProfile } from '../support/profile.ts';

const CALLER = '019a0000-0000-4000-8000-000000000001';
const MEMBER = '019a0000-0000-4000-8000-000000000002';
const until = '2026-12-09T13:00:00.000Z';
const URL_OF = (userId: string) => `https://pictures.example/${userId}`;

const person = (userId: string, roles: Role[], over: Partial<Person> = {}): Person => ({
  userId,
  email: `${userId}@example.com`,
  name: 'Sam',
  status: 'approved',
  roles,
  placements: [],
  createdAt: '2026-12-08T12:00:00.000Z',
  version: 1,
  picture: '2026-12-08T12:00:00.000Z',
  ...over,
});

interface Who {
  caller?: Person | undefined;
  session?: SupportSession;
}

function setup({ caller = person(CALLER, ['student']), session }: Who = {}) {
  const lines: string[] = [];
  const profile = noProfile();
  profile.pictures.save.mockImplementation(async () => caller);
  const links = { facebook: 'https://www.facebook.com/theirs' };
  profile.links.get.mockImplementation(async () => ({ links, private: false, version: 4 }));
  const app = createMeApp({
    ...noClasses(),
    authenticate: () => ({ userId: CALLER }),
    store: {
      get: async (id) =>
        id === CALLER ? caller : id === MEMBER ? person(MEMBER, ['student']) : undefined,
      session: async () => session,
      entry: async () => undefined,
      completions: async () => [],
      setName: async () => caller,
    } satisfies Partial<PeopleStore>,
    ...profile,
    metrics: createMetrics({ environment: 'test', write: () => undefined }),
    loggerFor: (correlationId) =>
      createLogger({ functionName: 'test', correlationId, write: (line) => lines.push(line) }),
  });
  const send = (method: string, path: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() },
      ...(body === undefined
        ? {}
        : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    });
  return { send, profile, lines };
}

const as64 = (bytes: Uint8Array) => ({ jpeg: Buffer.from(bytes).toString('base64') });
const square = jpeg({ width: 256, height: 256 });

describe('whose picture and links are answered', () => {
  const ownSupport = person(CALLER, ['support']);

  it('are the caller’s own, whatever their status', async () => {
    for (const status of STATUSES) {
      const t = setup({ caller: person(CALLER, ['student'], { status }) });
      expect(await (await t.send('GET', '/api/me')).json()).toMatchObject({
        picture: { url: URL_OF(CALLER) },
      });
      expect(await (await t.send('GET', '/api/me/links')).json()).toHaveProperty('private');
    }
  });

  it('are the viewed person’s during a view of them, without the choice', async () => {
    const t = setup({ caller: ownSupport, session: { userId: MEMBER, expiresAt: until } });
    const me = meSchema.parse(await (await t.send('GET', '/api/me')).json());
    expect(me.picture).toEqual({ url: URL_OF(MEMBER) });
    expect(await (await t.send('GET', '/api/me/links')).json()).toEqual({
      links: { facebook: 'https://www.facebook.com/theirs' },
    });
    expect(t.profile.links.get).toHaveBeenCalledWith(MEMBER);
    expect(t.profile.pictures.link).not.toHaveBeenCalledWith(CALLER);
  });

  it('are nobody’s during a role view', async () => {
    const t = setup({ caller: ownSupport, session: { role: 'student', expiresAt: until } });
    expect(await (await t.send('GET', '/api/me')).json()).not.toHaveProperty('picture');
    expect(await (await t.send('GET', '/api/me/links')).json()).toEqual({ links: {} });
    expect(t.profile.links.get).not.toHaveBeenCalled();
    expect(t.profile.pictures.link).not.toHaveBeenCalled();
  });

  it('leaves out the picture of someone who has none', async () => {
    const t = setup({ caller: person(CALLER, ['student'], { picture: undefined }) });
    expect(await (await t.send('GET', '/api/me')).json()).not.toHaveProperty('picture');
  });
});

describe('sending a picture', () => {
  it('saves a small square JPEG with no hidden details, and answers its link', async () => {
    const t = setup();
    const response = await t.send('PUT', '/api/me/picture', as64(square));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ url: URL_OF(CALLER) });
    const [given] = t.profile.pictures.save.mock.calls[0]!;
    expect(Uint8Array.from(given.jpeg)).toEqual(square);
    expect(given.userId).toBe(CALLER);
  });

  const padded = (bytes: number) => {
    // Entropy data may be of any length, so this is a right file of exactly that size.
    const small = jpeg({ width: 16, height: 16 });
    const extra = Array<number>(bytes - small.length).fill(5);
    return Uint8Array.from([...small.slice(0, -2), ...extra, ...small.slice(-2)]);
  };

  it('accepts exactly the largest size', async () => {
    const t = setup();
    const body = as64(padded(PROFILE_PICTURE_MAX_BYTES));
    expect((await t.send('PUT', '/api/me/picture', body)).status).toBe(200);
  });

  it.each([
    ['one byte too many', padded(PROFILE_PICTURE_MAX_BYTES + 1)],
    ['a side too long', jpeg({ width: 257, height: 257 })],
    ['not square', jpeg({ width: 256, height: 255 })],
    ['not a JPEG', Uint8Array.from([1, 2, 3])],
    ...DETAILS.map(
      ([what, made]) => [what, jpeg({ width: 16, height: 16, ...made })] as [string, Uint8Array],
    ),
  ])('refuses %s, and stores nothing', async (_what, bytes) => {
    const t = setup();
    expect((await t.send('PUT', '/api/me/picture', as64(bytes))).status).toBe(400);
    expect(t.profile.pictures.save).not.toHaveBeenCalled();
  });

  it('refuses a body that is not the picture, or too large', async () => {
    const t = setup();
    for (const body of [{}, { jpeg: '' }, { jpeg: '***' }, { ...as64(square), other: 1 }]) {
      expect((await t.send('PUT', '/api/me/picture', body)).status).toBe(400);
    }
    const large = { jpeg: 'A'.repeat(57 * 1024) };
    expect((await t.send('PUT', '/api/me/picture', large)).status).toBe(413);
    expect(t.profile.pictures.save).not.toHaveBeenCalled();
  });

  it.each(STATUSES.filter((one: Status) => one !== 'approved'))(
    'refuses a %s person before the body is used',
    async (status) => {
      const t = setup({ caller: person(CALLER, ['student'], { status }) });
      expect((await t.send('PUT', '/api/me/picture', 'not even JSON')).status).toBe(403);
    },
  );
});

describe('what is logged', () => {
  it('holds no address, link, or part of a picture', async () => {
    const t = setup();
    const sent = as64(square);
    await t.send('GET', '/api/me');
    await t.send('GET', '/api/me/links');
    await t.send('PUT', '/api/me/picture', sent);
    await t.send('PUT', '/api/me/links', {
      links: { x: 'https://x.com/secret_name', linkedin: 'https://bad.example/secret_name' },
      private: true,
      version: 0,
    });
    t.profile.pictures.save.mockRejectedValueOnce(new Error('Down.'));
    await t.send('PUT', '/api/me/picture', sent);

    const logged = t.lines.join('\n');
    expect(t.lines.length).toBeGreaterThan(0);
    for (const secret of ['secret_name', 'pictures.example', sent.jpeg.slice(0, 20), 'theirs']) {
      expect(logged).not.toContain(secret);
    }
  });
});
