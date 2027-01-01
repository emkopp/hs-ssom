// /courses and a class under it, for reading. For those who may view courses; the API decides
// which. Changing a class is under /teach.
import type { Me } from '@hs-ssom/shared';
import type { ReactNode } from 'react';
import type { Auth } from '../auth/auth.ts';
import { ClassPage } from '../features/courses/class-page.tsx';
import { CoursesPage } from '../features/courses/courses-page.tsx';
import { keyOf, type CourseAt } from '../features/courses/place.ts';
import { ItemPage } from '../features/courses/item-page.tsx';
import { SyllabusPage } from '../features/courses/syllabus-page.tsx';
import { pageTitle } from '../ui/school.ts';
import { SignedInPage } from './signed-in.tsx';

interface RouteProps {
  navigate: (url: string) => void;
}

interface ClassProps extends RouteProps {
  at: CourseAt;
  /** From "See as a student". It only adds a banner, for those who may teach. */
  preview: boolean;
}

function CoursesSection(
  props: RouteProps & { wide?: boolean; children: (auth: Auth, account: Me) => ReactNode },
) {
  return (
    <SignedInPage
      navigate={props.navigate}
      title={pageTitle('Courses')}
      heading={<h1>Courses</h1>}
      wide={props.wide ?? false}
    >
      {(auth, account) =>
        account.abilities.includes('courses.view') ? (
          props.children(auth, account)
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

const mayTeach = (account: Me) => account.abilities.includes('courses.teach');

export function CoursesRoute({ navigate }: RouteProps) {
  return (
    <CoursesSection navigate={navigate}>{(auth) => <CoursesPage auth={auth} />}</CoursesSection>
  );
}

export function ClassRoute(props: ClassProps & { sectionId?: string | undefined }) {
  const { navigate, preview, ...place } = props;
  return (
    <CoursesSection navigate={navigate} wide>
      {(auth, account) => (
        <ClassPage
          key={keyOf(place.at).join(' ')}
          auth={auth}
          {...place}
          preview={preview && mayTeach(account)}
        />
      )}
    </CoursesSection>
  );
}

export function SyllabusRoute({ navigate, preview, ...place }: ClassProps) {
  return (
    <CoursesSection navigate={navigate} wide>
      {(auth, account) => (
        <SyllabusPage auth={auth} {...place} preview={preview && mayTeach(account)} />
      )}
    </CoursesSection>
  );
}

export function ItemRoute(props: ClassProps & { itemId: string }) {
  const { navigate, preview, ...place } = props;
  return (
    <CoursesSection navigate={navigate} wide>
      {(auth, account) => (
        <ItemPage
          key={`${keyOf(place.at).join(' ')} ${place.itemId}`}
          auth={auth}
          {...place}
          preview={preview && mayTeach(account)}
        />
      )}
    </CoursesSection>
  );
}
