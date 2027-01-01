// /teach and the classes under it. For those who may teach; the API decides which classes.
import type { ReactNode } from 'react';
import type { Auth } from '../auth/auth.ts';
import { keyOf, type CourseAt } from '../features/courses/place.ts';
import { TeachDocumentPage } from '../features/teach/document-page.tsx';
import { TeachSyllabusPage } from '../features/teach/syllabus-page.tsx';
import { TeachPage } from '../features/teach/teach-page.tsx';
import { TeachWeekPage } from '../features/teach/week-page.tsx';
import { pageTitle } from '../ui/school.ts';
import { SignedInPage } from './signed-in.tsx';

interface RouteProps {
  navigate: (url: string) => void;
}

interface ClassProps extends RouteProps {
  at: CourseAt;
}

function TeachSection(props: RouteProps & { children: (auth: Auth) => ReactNode }) {
  return (
    <SignedInPage
      navigate={props.navigate}
      title={pageTitle('Teach')}
      heading={<h1>Teach</h1>}
      wide
    >
      {(auth, account) =>
        account.abilities.includes('courses.teach') ? (
          props.children(auth)
        ) : (
          <>
            <h1>Teach</h1>
            <p>You do not have access to this page.</p>
          </>
        )
      }
    </SignedInPage>
  );
}

export function TeachRoute({ navigate }: RouteProps) {
  return <TeachSection navigate={navigate}>{(auth) => <TeachPage auth={auth} />}</TeachSection>;
}

export function TeachWeekRoute({
  navigate,
  ...place
}: ClassProps & { sectionId?: string | undefined }) {
  return (
    <TeachSection navigate={navigate}>
      {(auth) => (
        // A new page for each class, so nothing typed for one carries to another.
        <TeachWeekPage key={keyOf(place.at).join(' ')} auth={auth} {...place} />
      )}
    </TeachSection>
  );
}

export function TeachSyllabusRoute({ navigate, ...place }: ClassProps) {
  return (
    <TeachSection navigate={navigate}>
      {(auth) => <TeachSyllabusPage key={keyOf(place.at).join(' ')} auth={auth} {...place} />}
    </TeachSection>
  );
}

export function TeachDocumentRoute({ navigate, ...place }: ClassProps & { itemId: string }) {
  return (
    <TeachSection navigate={navigate}>
      {(auth) => <TeachDocumentPage auth={auth} {...place} />}
    </TeachSection>
  );
}
