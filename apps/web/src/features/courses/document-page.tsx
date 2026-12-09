// One document: a PDF is shown in the page and can be downloaded, a Word document can only
// be downloaded (contracts/pages-and-text.md).
import type { Item } from '@hs-ssom/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { lazy, Suspense, useState } from 'react';
import { SignInRequiredError, type NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { getDocumentLink } from './api.ts';
import { downloads } from './downloads.ts';
import './courses.css';

// Loaded only when a PDF is opened.
const PdfViewer = lazy(() => import('./pdf-viewer.tsx'));

interface Props {
  auth: NotesAuth;
  classId: string;
  yearId: string;
  item: Item;
  /** What to call the course, once it is known. */
  courseName?: string;
}

// A link is good for 5 minutes, so one is not kept for longer than a few.
const LINK_STALE_MS = 3 * 60 * 1000;

export function DocumentPage({ auth, classId, yearId, item, courseName }: Props) {
  const isPdf = item.fileType === 'pdf';
  const [unreadable, setUnreadable] = useState(false);
  const view = useQuery({
    queryKey: ['document-link', classId, yearId, item.id, 'view'],
    queryFn: () => getDocumentLink(auth, classId, yearId, item.id, 'view'),
    enabled: isPdf,
    staleTime: LINK_STALE_MS,
    gcTime: LINK_STALE_MS,
    retry: false,
  });
  const download = useMutation({
    mutationFn: () => getDocumentLink(auth, classId, yearId, item.id, 'download'),
    onSuccess: (url) => downloads.start(url),
    onError(error) {
      if (error instanceof SignInRequiredError) auth.signIn();
    },
  });

  const problem = view.error ?? download.error;
  return (
    <>
      {courseName && (
        <p>
          <Link to="/courses/$classId/$yearId" params={{ classId, yearId }}>
            {courseName}
          </Link>
        </p>
      )}
      <h1 className="course-title">{item.title}</h1>
      <p className="muted">{isPdf ? 'PDF' : 'Word document'}</p>
      <div className="course-actions">
        <button type="button" disabled={download.isPending} onClick={() => download.mutate()}>
          Download
        </button>
      </div>
      {(problem || unreadable) && (
        <p role="alert">
          The document could not be opened.
          {problem ? referenceOf(problem) : null}
        </p>
      )}
      {isPdf && view.data && !unreadable && (
        <Suspense fallback={<p className="muted">Loading…</p>}>
          <PdfViewer url={view.data} onFailure={() => setUnreadable(true)} />
        </Suspense>
      )}
    </>
  );
}
