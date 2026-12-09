// The class and year lists, and how a placement is written on screen.
import type { ListKind, Placement } from '@hs-ssom/shared';
import { useQuery } from '@tanstack/react-query';
import { getEntries } from '../account/api.ts';
import type { NotesAuth } from '../notes/api.ts';

export function useEntries(auth: NotesAuth, kind: ListKind, enabled = true) {
  return useQuery({
    queryKey: ['admin', 'list', kind],
    queryFn: () => getEntries(auth, kind),
    enabled,
  });
}

export function usePlacementNames(auth: NotesAuth, enabled: boolean) {
  const classes = useEntries(auth, 'class', enabled);
  const years = useEntries(auth, 'year', enabled);
  return ({ classId, yearId }: Placement) =>
    [
      classes.data?.find((one) => one.id === classId)?.name ?? '…',
      years.data?.find((one) => one.id === yearId)?.name ?? '…',
    ].join(', ');
}
