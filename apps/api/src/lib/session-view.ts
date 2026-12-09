// A support session as the screen shows it, with the member's name.
import type { SupportSessionView } from '@hs-ssom/shared';
import type { PeopleStore, SupportSession } from '../data/people.ts';

export async function describeSession(
  people: Pick<PeopleStore, 'get'>,
  session: SupportSession,
): Promise<SupportSessionView> {
  const { expiresAt } = session;
  if ('role' in session) return { userId: null, name: null, role: session.role, expiresAt };
  const member = await people.get(session.userId);
  const name = member ? (member.name ?? member.email) : null;
  return { userId: session.userId, name, role: null, expiresAt };
}
