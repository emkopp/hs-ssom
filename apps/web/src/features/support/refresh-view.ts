// Starting or ending a session changes who every answer is about, so everything read
// before is thrown away and read again.
import type { QueryClient } from '@tanstack/react-query';

/** Not about anyone, so kept. */
const PUBLIC: ReadonlySet<unknown> = new Set(['runtime-config', 'auth']);

export function refreshView(queryClient: QueryClient) {
  queryClient.getMutationCache().clear();
  return queryClient.resetQueries({ predicate: (query) => !PUBLIC.has(query.queryKey[0]) });
}
