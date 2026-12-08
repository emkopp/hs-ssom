// The access check for protected routes (specs/004-roles-and-admin/contracts/access.md).
//
// The caller's record is read on every request, not taken from the sign-in token, so a
// change to someone's access applies to their next request. Anything unknown or failing
// refuses.
import { abilitiesOf, type Ability } from '@hs-ssom/shared';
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
