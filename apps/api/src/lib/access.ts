// The access check for protected routes (specs/004-roles-and-admin/contracts/access.md).
//
// The caller's record is read on every request, not taken from the sign-in token, so a
// change to someone's access applies to their next request. Anything unknown or failing
// refuses.
//
// During a support session the caller has the abilities of what they are viewing, may only
// look, and gets no note text.
import {
  abilitiesOf,
  supportTarget,
  type Ability,
  type Placement,
  type Role,
  type Status,
} from '@hs-ssom/shared';
import type { MiddlewareHandler } from 'hono';
import type { PeopleStore, Person, SupportSession } from '../data/people.ts';
import type { AppEnv } from './app.ts';
import { AppError } from './errors.ts';
import type { Logger } from './logger.ts';

export type PeopleLookup = Pick<PeopleStore, 'get' | 'session'>;

export { supportTarget };

export interface Access {
  /** Who the answers are about: the caller, or what their session views. */
  person: Person | undefined;
  abilities: Ability[];
  session?: SupportSession;
}

export async function accessOf(people: PeopleLookup, userId: string): Promise<Access> {
  const caller = await people.get(userId);
  const own = { person: caller, abilities: abilitiesOf(caller) };
  // Only support can have a session, so no one else costs a second read.
  if (!caller || !own.abilities.includes('support.impersonate')) return own;
  const session = await people.session(userId);
  if (!session) return own;
  if ('role' in session) {
    const person: Person = { ...caller, roles: [session.role], placements: [] };
    return { person, abilities: abilitiesOf(person), session };
  }
  const member = await people.get(session.userId);
  // One who may no longer be impersonated is shown nothing; the session can still be ended.
  const person = member && supportTarget(member) ? member : undefined;
  return { person, abilities: abilitiesOf(person), session };
}

const forbidden = () => new AppError(403, 'forbidden', 'You do not have access to this.');

/** Refuses a change, or anything private, while the caller has a session. */
export function refuseDuringSession(access: Access): void {
  if (access.session) throw forbidden();
}

/** The caller's access, or a refusal that asks for a retry when it cannot be read. */
async function checkedAccess(people: PeopleLookup, userId: string, logger: Logger) {
  try {
    return await accessOf(people, userId);
  } catch (error) {
    logger.error('access.check_failed', { error });
    throw new AppError(503, 'retry_later', 'Your access could not be checked. Please try again.');
  }
}

export function requireAbility(people: PeopleLookup, ability: Ability): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const access = await checkedAccess(people, c.get('userId'), c.get('logger'));
    if (!access.abilities.includes(ability)) throw forbidden();
    if (ability === 'notes.own' || !['GET', 'HEAD'].includes(c.req.method)) {
      refuseDuringSession(access);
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
