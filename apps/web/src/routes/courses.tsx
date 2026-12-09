// /courses and a course under it. For those who may view courses; the API decides which.
import type { ReactNode } from 'react';
import type { Auth } from '../auth/auth.ts';
import { CoursePage } from '../features/courses/course-page.tsx';
import { CoursesPage } from '../features/courses/courses-page.tsx';
import { TextPage } from '../features/courses/text-page.tsx';
import { pageTitle } from '../ui/school.ts';
import { SignedInPage } from './signed-in.tsx';

interface RouteProps {
  navigate: (url: string) => void;
}

function CoursesSection(props: RouteProps & { children: (auth: Auth) => ReactNode }) {
  return (
    <SignedInPage navigate={props.navigate} title={pageTitle('Courses')} heading={<h1>Courses</h1>}>
      {(auth, account) =>
        account.abilities.includes('courses.view') ? (
          props.children(auth)
        ) : (
          <>
            <h1>Courses</h1>
            <p>You do not have access to this page.</p>
          </>
        )
      }
    </SignedInPage>
  );
}

export function CoursesRoute({ navigate }: RouteProps) {
  return (
    <CoursesSection navigate={navigate}>{(auth) => <CoursesPage auth={auth} />}</CoursesSection>
  );
}

export function CourseRoute(props: RouteProps & { classId: string; yearId: string }) {
  const { classId, yearId } = props;
  return (
    <CoursesSection navigate={props.navigate}>
      {(auth) => (
        // A new page for each course, so nothing typed for one carries to another.
        <CoursePage key={`${classId} ${yearId}`} auth={auth} classId={classId} yearId={yearId} />
      )}
    </CoursesSection>
  );
}

export function TextRoute(props: RouteProps & { classId: string; yearId: string; itemId: string }) {
  const { classId, yearId, itemId } = props;
  return (
    <CoursesSection navigate={props.navigate}>
      {(auth) => (
        <TextPage
          key={`${classId} ${yearId} ${itemId}`}
          auth={auth}
          classId={classId}
          yearId={yearId}
          itemId={itemId}
        />
      )}
    </CoursesSection>
  );
}
