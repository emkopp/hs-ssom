// The grade of each pattern (docs/specs/016-fast-tracks/data-model.md "Diagrams", research R2): the
// model's own, or else the best grade among its equivalents, with their places. The tool that
// builds the document pages follows the same rule, and a test compares the two.
import type { Assessment, GradedList, Model, PatternList, Status } from './types.ts';

/** Best first. */
export const STATUS_ORDER: readonly Status[] = ['implemented', 'implied', 'opportunity', 'na'];

const key = (list: string, id: string) => `${list}/${id}`;

/** Which patterns are equivalent, in both directions. */
function equivalentsOf(lists: readonly PatternList[]) {
  const index = new Map<string, Set<string>>();
  const add = (one: string, other: string) =>
    index.set(one, (index.get(one) ?? new Set()).add(other));
  for (const list of lists) {
    for (const pattern of list.patterns) {
      for (const other of pattern.equivalents ?? []) {
        add(key(list.id, pattern.id), key(other.list, other.id));
        add(key(other.list, other.id), key(list.id, pattern.id));
      }
    }
  }
  return index;
}

/** The lists that the model names, in its order, with every pattern graded. */
export function gradePatterns(model: Model, lists: readonly PatternList[]): GradedList[] {
  const index = equivalentsOf(lists);
  const own = (list: string, id: string) => model.assessments[list]?.[id];
  const nameOf = (list: PatternList, id: string) =>
    list.patterns.find((pattern) => pattern.id === id)?.name ?? id;

  function derived(listId: string, id: string): Assessment {
    const candidates = [...(index.get(key(listId, id)) ?? [])].sort().flatMap((one) => {
      const [other = '', otherId = ''] = one.split('/');
      const assessment = own(other, otherId);
      const list = lists.find((found) => found.id === other);
      return assessment && list ? [{ list, id: otherId, assessment }] : [];
    });
    if (candidates.length === 0) return { status: 'na' };
    const rank = (status: Status) => STATUS_ORDER.indexOf(status);
    const best = Math.min(...candidates.map((one) => rank(one.assessment.status)));
    const chosen = candidates.filter((one) => rank(one.assessment.status) === best);
    const { check, note } = chosen[0]!.assessment;
    return {
      status: STATUS_ORDER[best]!,
      sites: chosen.flatMap((one) => one.assessment.sites ?? []),
      derivedFrom: chosen
        .map((one) => `${one.list.shortName}: ${nameOf(one.list, one.id)}`)
        .join('; '),
      ...(check ? { check } : {}),
      ...(note ? { note } : {}),
    };
  }

  return model.lens.catalogs.map((listId) => {
    const found = lists.find((list) => list.id === listId);
    if (!found) throw new Error(`patterns.json has no list "${listId}".`);
    const { id, name, shortName, publisher, url } = found;
    return {
      id,
      name,
      shortName,
      publisher,
      url,
      patterns: found.patterns.map((pattern) => ({
        id: pattern.id,
        name: pattern.name,
        summary: pattern.summary,
        url: pattern.url,
        assessment: own(listId, pattern.id) ?? derived(listId, pattern.id),
      })),
    };
  });
}
