// The note list, adding to it, and deleting from it, using TanStack Query to hold the server's data.
import type { Note, NoteList } from '@hs-ssom/shared';
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import { createNote, deleteNote, listNotes, type NotesAuth } from './api.ts';

const NOTES_KEY = ['notes'] as const;

/** One page at a time. TanStack Query calls a "load more" list an "infinite query". */
export function useNoteList(auth: NotesAuth) {
  return useInfiniteQuery({
    queryKey: NOTES_KEY,
    queryFn: ({ pageParam }) => listNotes(auth, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    // The user retries with a button. Automatic retries would also repeat the one
    // sign-in refresh that each request is allowed.
    retry: false,
  });
}

export function useAddNote(auth: NotesAuth) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ text, key }: { text: string; key: string }) => createNote(auth, text, key),
    retry: false,
    async onSuccess(note: Note) {
      // A list request still running could otherwise replace the list without the note.
      await queryClient.cancelQueries({ queryKey: NOTES_KEY });
      queryClient.setQueryData<InfiniteData<NoteList, string | null>>(NOTES_KEY, (data) => {
        const [first, ...rest] = data?.pages ?? [];
        if (!data || !first) return data;
        // A repeated request returns a note that may be listed already.
        const listed = data.pages.some((page) => page.notes.some(({ id }) => id === note.id));
        if (listed) return data;
        return { ...data, pages: [{ ...first, notes: [note, ...first.notes] }, ...rest] };
      });
    },
  });
}

export function useDeleteNote(auth: NotesAuth) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteNote(auth, id),
    retry: false,
    async onSuccess(_nothing, id) {
      // A list request still running could otherwise bring the note back.
      await queryClient.cancelQueries({ queryKey: NOTES_KEY });
      queryClient.setQueryData<InfiniteData<NoteList, string | null>>(NOTES_KEY, (data) => {
        if (!data) return data;
        const pages = data.pages.map((page) => ({
          ...page,
          notes: page.notes.filter((note) => note.id !== id),
        }));
        return { ...data, pages };
      });
    },
  });
}
