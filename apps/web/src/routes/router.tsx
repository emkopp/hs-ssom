// Routes are declared in code (rather than generated from file names), which avoids a code
// generation step. TanStack Router checks link targets against these types.
import { NOTES_SHOWN } from '@hs-ssom/shared';
import {
  createRootRoute,
  createRoute,
  createRouter,
  type RouterHistory,
} from '@tanstack/react-router';
import { CALLBACK_PATH } from '../auth/auth.ts';
import { AccountRoute, DevicesRoute } from './account.tsx';
import {
  AdminRoute,
  ClassesRoute,
  ListsRoute,
  OfferingRoute,
  PeopleRoute,
  PersonRoute,
} from './admin.tsx';
import { ArchitectureRoute } from './architecture.tsx';
import { ArrivalRoute } from './arrival.tsx';
import { AuthCallbackRoute } from './auth-callback.tsx';
import { ClassRoute, CoursesRoute, ItemRoute, SyllabusRoute } from './courses.tsx';
import { FastTrackRoute, FastTracksRoute } from './fast-tracks.tsx';
import { HomePage } from './home.tsx';
import { NotesRoute } from './notes.tsx';
import { NotFoundPage } from './not-found.tsx';
import { PrivacyPage } from './privacy.tsx';
import { RootLayout } from './root.tsx';
import { StaySignedInRoute } from './stay-signed-in.tsx';
import { SupportRoute } from './support.tsx';
import { TeachDocumentRoute, TeachRoute, TeachSyllabusRoute, TeachWeekRoute } from './teach.tsx';

export interface RouterOptions {
  /** Leaves the site, for Cognito's pages. Tests replace it. */
  navigate?: (url: string) => void;
}

/** "?preview=1" comes from "See as a student". Anything else in the address is dropped. */
const previewSearch = (search: Record<string, unknown>): { preview?: 1 } =>
  Number(search.preview) === 1 ? { preview: 1 } : {};

/** Tests pass an in-memory history; the browser uses its own address bar. */
export function createAppRouter(history?: RouterHistory, options: RouterOptions = {}) {
  const navigate = options.navigate ?? ((url: string) => window.location.assign(url));
  // Read before the router starts, which can rewrite the query part of the address. The
  // sign-in library needs it exactly as Cognito sent it.
  const arrivedAt = history
    ? history.location.href
    : window.location.pathname + window.location.search;

  const rootRoute = createRootRoute({
    component: RootLayout,
    notFoundComponent: () => <NotFoundPage navigate={navigate} />,
  });

  const homeRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: () => <HomePage navigate={navigate} />,
  });

  const privacyRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/privacy',
    component: () => <PrivacyPage navigate={navigate} />,
  });

  const notesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/notes',
    // While notes are hidden, an old link leads to where signing in does.
    component: () =>
      NOTES_SHOWN ? <NotesRoute navigate={navigate} /> : <ArrivalRoute navigate={navigate} />,
  });

  const accountRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/account',
    component: () => <AccountRoute navigate={navigate} />,
  });

  const devicesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/account/devices',
    component: () => <DevicesRoute navigate={navigate} />,
  });

  const staySignedInRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/signed-in',
    component: () => <StaySignedInRoute navigate={navigate} />,
  });

  const fastTracksRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/fast-tracks',
    component: () => <FastTracksRoute navigate={navigate} />,
  });

  const fastTrackRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/fast-tracks/$trackId',
    component: function OneFastTrack() {
      return <FastTrackRoute {...fastTrackRoute.useParams()} navigate={navigate} />;
    },
  });

  const adminRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/admin',
    component: () => <AdminRoute navigate={navigate} />,
  });

  const peopleRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/admin/people',
    component: () => <PeopleRoute navigate={navigate} />,
  });

  const personRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/admin/people/$userId',
    component: function Person() {
      const { userId } = personRoute.useParams();
      return <PersonRoute navigate={navigate} userId={userId} />;
    },
  });

  const classesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/admin/classes',
    component: () => <ClassesRoute navigate={navigate} />,
  });

  const offeringRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/admin/classes/$offeringId',
    component: function OneOffering() {
      const { offeringId } = offeringRoute.useParams();
      return <OfferingRoute navigate={navigate} offeringId={offeringId} />;
    },
  });

  const listsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/admin/lists',
    component: () => <ListsRoute navigate={navigate} />,
  });

  const supportRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/support',
    component: () => <SupportRoute navigate={navigate} />,
  });

  const architectureRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/support/architecture',
    component: () => <ArchitectureRoute navigate={navigate} />,
  });

  const coursesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/courses',
    component: () => <CoursesRoute navigate={navigate} />,
  });

  const classRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/courses/$classId/$yearId',
    validateSearch: previewSearch,
    component: function OneClass() {
      const preview = classRoute.useSearch().preview === 1;
      return <ClassRoute at={classRoute.useParams()} navigate={navigate} preview={preview} />;
    },
  });

  const weekRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/courses/$classId/$yearId/weeks/$sectionId',
    validateSearch: previewSearch,
    component: function OneWeek() {
      const preview = weekRoute.useSearch().preview === 1;
      const { sectionId, ...at } = weekRoute.useParams();
      return <ClassRoute at={at} sectionId={sectionId} navigate={navigate} preview={preview} />;
    },
  });

  const syllabusRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/courses/$classId/$yearId/syllabus',
    validateSearch: previewSearch,
    component: function OneSyllabus() {
      const preview = syllabusRoute.useSearch().preview === 1;
      return <SyllabusRoute at={syllabusRoute.useParams()} navigate={navigate} preview={preview} />;
    },
  });

  const itemRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/courses/$classId/$yearId/items/$itemId',
    validateSearch: previewSearch,
    component: function OneItem() {
      const preview = itemRoute.useSearch().preview === 1;
      const { itemId, ...at } = itemRoute.useParams();
      return <ItemRoute at={at} itemId={itemId} navigate={navigate} preview={preview} />;
    },
  });

  const teachRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/teach',
    component: () => <TeachRoute navigate={navigate} />,
  });

  const teachClassRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/teach/$classId/$yearId',
    component: function TeachClass() {
      return <TeachWeekRoute at={teachClassRoute.useParams()} navigate={navigate} />;
    },
  });

  const teachWeekRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/teach/$classId/$yearId/weeks/$sectionId',
    component: function TeachWeek() {
      const { sectionId, ...at } = teachWeekRoute.useParams();
      return <TeachWeekRoute at={at} sectionId={sectionId} navigate={navigate} />;
    },
  });

  const teachSyllabusRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/teach/$classId/$yearId/syllabus',
    component: function TeachSyllabus() {
      return <TeachSyllabusRoute at={teachSyllabusRoute.useParams()} navigate={navigate} />;
    },
  });

  const teachItemRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/teach/$classId/$yearId/items/$itemId',
    component: function TeachItem() {
      const { itemId, ...at } = teachItemRoute.useParams();
      return <TeachDocumentRoute at={at} itemId={itemId} navigate={navigate} />;
    },
  });

  const builtClassRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/classes/$offeringId',
    validateSearch: previewSearch,
    component: function BuiltClass() {
      const preview = builtClassRoute.useSearch().preview === 1;
      const { offeringId } = builtClassRoute.useParams();
      return <ClassRoute at={{ offeringId }} navigate={navigate} preview={preview} />;
    },
  });

  const builtWeekRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/classes/$offeringId/weeks/$sectionId',
    validateSearch: previewSearch,
    component: function BuiltWeek() {
      const preview = builtWeekRoute.useSearch().preview === 1;
      const { offeringId, sectionId } = builtWeekRoute.useParams();
      return (
        <ClassRoute
          at={{ offeringId }}
          sectionId={sectionId}
          navigate={navigate}
          preview={preview}
        />
      );
    },
  });

  const builtSyllabusRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/classes/$offeringId/syllabus',
    validateSearch: previewSearch,
    component: function BuiltSyllabus() {
      const preview = builtSyllabusRoute.useSearch().preview === 1;
      const { offeringId } = builtSyllabusRoute.useParams();
      return <SyllabusRoute at={{ offeringId }} navigate={navigate} preview={preview} />;
    },
  });

  const builtItemRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/classes/$offeringId/items/$itemId',
    validateSearch: previewSearch,
    component: function BuiltItem() {
      const preview = builtItemRoute.useSearch().preview === 1;
      const { offeringId, itemId } = builtItemRoute.useParams();
      return (
        <ItemRoute at={{ offeringId }} itemId={itemId} navigate={navigate} preview={preview} />
      );
    },
  });

  const builtTeachRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/teach/classes/$offeringId',
    component: function BuiltTeach() {
      const { offeringId } = builtTeachRoute.useParams();
      return <TeachWeekRoute at={{ offeringId }} navigate={navigate} />;
    },
  });

  const builtTeachWeekRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/teach/classes/$offeringId/weeks/$sectionId',
    component: function BuiltTeachWeek() {
      const { offeringId, sectionId } = builtTeachWeekRoute.useParams();
      return <TeachWeekRoute at={{ offeringId }} sectionId={sectionId} navigate={navigate} />;
    },
  });

  const builtTeachSyllabusRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/teach/classes/$offeringId/syllabus',
    component: function BuiltTeachSyllabus() {
      const { offeringId } = builtTeachSyllabusRoute.useParams();
      return <TeachSyllabusRoute at={{ offeringId }} navigate={navigate} />;
    },
  });

  const builtTeachItemRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/teach/classes/$offeringId/items/$itemId',
    component: function BuiltTeachItem() {
      const { offeringId, itemId } = builtTeachItemRoute.useParams();
      return <TeachDocumentRoute at={{ offeringId }} itemId={itemId} navigate={navigate} />;
    },
  });

  const callbackRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: CALLBACK_PATH,
    component: () => (
      <AuthCallbackRoute navigate={navigate} callbackUrl={window.location.origin + arrivedAt} />
    ),
  });

  const routeTree = rootRoute.addChildren([
    homeRoute,
    privacyRoute,
    notesRoute,
    accountRoute,
    devicesRoute,
    staySignedInRoute,
    fastTracksRoute,
    fastTrackRoute,
    adminRoute,
    peopleRoute,
    personRoute,
    classesRoute,
    offeringRoute,
    listsRoute,
    supportRoute,
    architectureRoute,
    coursesRoute,
    classRoute,
    weekRoute,
    syllabusRoute,
    itemRoute,
    teachRoute,
    teachClassRoute,
    teachWeekRoute,
    teachSyllabusRoute,
    teachItemRoute,
    builtClassRoute,
    builtWeekRoute,
    builtSyllabusRoute,
    builtItemRoute,
    builtTeachRoute,
    builtTeachWeekRoute,
    builtTeachSyllabusRoute,
    builtTeachItemRoute,
    callbackRoute,
  ]);
  return createRouter({ routeTree, ...(history ? { history } : {}) });
}

export type AppRouter = ReturnType<typeof createAppRouter>;

declare module '@tanstack/react-router' {
  interface Register {
    router: AppRouter;
  }
}
