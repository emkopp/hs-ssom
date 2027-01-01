// The bar of the admin section. The number of people waiting comes only from the list that the
// approval page has read and still keeps: the bar never asks for it.
import { useInfiniteQuery } from '@tanstack/react-query';
import type { NotesAuth } from '../notes/api.ts';
import { SectionBar } from '../../ui/section-bar.tsx';
import { queueOptions } from './queue-page.tsx';

export function AdminBar({ auth }: { auth: NotesAuth }) {
  const queue = useInfiniteQuery({ ...queueOptions(auth), enabled: false });
  const waiting = queue.data?.pages.reduce((total, page) => total + page.people.length, 0);
  let count: string | undefined;
  // Nothing while unread or after a failure, so that nothing never stands for zero.
  if (waiting !== undefined && !queue.error) {
    if (waiting === 0 && !queue.hasNextPage) count = 'None waiting';
    else if (waiting > 0) count = `${waiting}${queue.hasNextPage ? '+' : ''} waiting`;
  }
  return (
    <SectionBar
      name="Admin pages"
      pages={[
        {
          to: '/admin',
          title: 'Approval requests',
          line: 'People who asked to join',
          exact: true,
          count,
        },
        { to: '/admin/people', title: 'People', line: 'Find a person' },
        { to: '/admin/classes', title: 'Classes', line: 'Classes people attend' },
        { to: '/admin/lists', title: 'Lists', line: 'Programs, years, and terms' },
      ]}
    />
  );
}
