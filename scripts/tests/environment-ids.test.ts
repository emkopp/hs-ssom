// How the IDs of an environment are found (docs/specs/014-production, contracts/access.md). The
// AWS command is a stand-in: nothing real is run.
import { describe, expect, it } from 'vitest';
import { findEnvironmentIds, type Run } from '../environment-ids.ts';
import { fakeAws, idsOf, tagsOf, world, type World } from './fake-aws.ts';

function find(state: World) {
  const calls: string[][] = [];
  const run: Run = (command, args, options) => {
    calls.push([command, ...args]);
    // What AWS answers holds IDs, so it is read and never shown.
    expect(options?.capture).toBe(true);
    return fakeAws(state, args);
  };
  return { result: () => findEnvironmentIds(run), calls };
}

/** The message of the refusal, which must hold no ID. */
function refusal(state: World): string {
  let message = '';
  try {
    find(state).result();
  } catch (error) {
    message = (error as Error).message;
  }
  expect(message).not.toBe('');
  for (const id of [...Object.values(idsOf('dev')), ...Object.values(idsOf('prod'))]) {
    expect(message).not.toContain(id);
  }
  expect(message).not.toMatch(/(dev|prod)\w*Id\b|secondId|arn:/);
  return message;
}

describe('findEnvironmentIds', () => {
  it('finds all five of both environments', () => {
    const t = find(world('dev', 'prod'));
    expect(t.result()).toEqual({ dev: idsOf('dev'), prod: idsOf('prod') });
  });

  it('only reads', () => {
    const t = find(world('dev', 'prod'));
    t.result();
    for (const [command, , operation] of t.calls) {
      expect(command).toBe('aws');
      expect(operation).toMatch(/^(list|get|describe)-/);
    }
  });

  it('says that production does not exist yet when it has none of the five', () => {
    expect(find(world('dev')).result()).toEqual({ dev: idsOf('dev'), prod: null });
  });

  it.each([
    ['apis', 'API'],
    ['pools', 'user pool'],
    ['distributions', 'distribution'],
    ['accessControls', 'access control'],
    ['headerPolicies', 'header policy'],
  ] as const)('refuses when dev is missing its %s', (list, kind) => {
    const state = world('dev');
    state[list] = [];
    const message = refusal(state);
    expect(message).toContain('dev');
    expect(message).toContain(kind);
  });

  it.each(['apis', 'pools', 'distributions', 'accessControls', 'headerPolicies'] as const)(
    'refuses when production has some but not all, without its %s',
    (list) => {
      const state = world('dev', 'prod');
      state[list] = state[list].filter((item) => !item.name.startsWith('hs-ssom-prod')) as never;
      expect(refusal(state)).toMatch(/production.*finish the release/is);
    },
  );

  it.each(['apis', 'pools', 'distributions', 'accessControls', 'headerPolicies'] as const)(
    'refuses two %s of one name, the second on a later page',
    (list) => {
      const state = world('dev', 'prod');
      state.pageSize = 1;
      const items: { id: string; name: string }[] = state[list];
      items.push({ ...items[0]!, id: 'secondId' });
      expect(refusal(state)).toMatch(/dev.*more than one|more than one.*dev/is);
    },
  );

  it('reads every page', () => {
    const state = world('dev', 'prod');
    state.pageSize = 1;
    expect(find(state).result()).toEqual({ dev: idsOf('dev'), prod: idsOf('prod') });
  });

  it.each(['apis', 'pools', 'distributions'] as const)(
    'refuses %s of the right name with the other environment’s tags, or with none',
    (list) => {
      for (const tags of [tagsOf('dev'), {}, { environment: 'prod' }, { project: 'hs-ssom' }]) {
        const state = world('dev', 'prod');
        state[list][1]!.tags = tags as never;
        expect(refusal(state)).toMatch(/prod.*tags/is);
      }
    },
  );

  it.each([
    ['accessControls', 'access control'],
    ['headerPolicies', 'header policy'],
  ] as const)('refuses one of the %s that the distribution does not use', (field, kind) => {
    const state = world('dev', 'prod');
    state.distributions[1]![field] = ['somethingElse'];
    const message = refusal(state);
    expect(message).toContain('prod');
    expect(message).toContain(`${kind} is not used`);
  });

  it('accepts a header policy that only another cache behaviour uses', () => {
    const state = world('dev');
    state.distributions[0]!.headerPolicies = ['other', idsOf('dev').header_policy];
    expect(find(state).result().dev).toEqual(idsOf('dev'));
  });

  it('refuses when AWS cannot be read', () => {
    const run: Run = () => ({ status: 254, stdout: '' });
    expect(() => findEnvironmentIds(run)).toThrow(/Could not read/);
  });
});
