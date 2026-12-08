// The caller's own account. It decides only what the screen shows: the API checks every
// request itself.
import { useQuery } from '@tanstack/react-query';
import type { NotesAuth } from '../notes/api.ts';
import { getMe } from './api.ts';

export const ME_KEY = ['me'] as const;

export function useMe(auth: NotesAuth, enabled = true) {
  return useQuery({ queryKey: ME_KEY, queryFn: () => getMe(auth), enabled });
}
