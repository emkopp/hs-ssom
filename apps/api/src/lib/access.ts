// The access check for protected routes (specs/004-roles-and-admin/contracts/access.md).
//
// The caller's record is read on every request, not taken from the sign-in token, so a
// change to someone's access applies to their next request. Anything unknown or failing
// refuses.
import { abilitiesOf, type Ability, type Placement, type Role, type Status } from '@hs-ssom/shared';
import type { MiddlewareHandler } from 'hono';
import type { PeopleStore } from '../data/people.ts';
import type { AppEnv } from './app.ts';
import { AppError } from './errors.ts';

export type PeopleLookup = Pick<PeopleStore, 'get'>;

export function requireAbility(people: PeopleLookup, ability: Ability): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    let person;
    try {
      person = await people.get(c.get('userId'));
    } catch (error) {
      c.get('logger').error('access.check_failed', { error });
      throw new AppError(503, 'retry_later', 'Your access could not be checked. Please try again.');
    }
    if (!abilitiesOf(person).includes(ability)) {
      throw new AppError(403, 'forbidden', 'You do not have access to this.');
    }
    await next();
  };
}

/**
 * Whether the caller may use something limited to a class, a year, or both. Those who may
 * view the admin section may; others need one placement that matches everything named.
 */
export function mayUsePlacement(
  person: { status: Status; roles: readonly Role[]; placements: Placement[] } | undefined,
  limit: { classId?: string; yearId?: string },
): boolean {
  const abilities = abilitiesOf(person);
  if (abilities.includes('admin.view')) return true;
  if (!abilities.includes('placement.own') || (!limit.classId && !limit.yearId)) return false;
  return person!.placements.some(
    (one) =>
      (!limit.classId || one.classId === limit.classId) &&
      (!limit.yearId || one.yearId === limit.yearId),
  );
}
