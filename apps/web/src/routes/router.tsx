// Routes are declared in code (rather than generated from file names), which avoids a code
// generation step. TanStack Router checks link targets against these types.
import {
  createRootRoute,
  createRoute,
  createRouter,
  type RouterHistory,
} from '@tanstack/react-router';
import { CALLBACK_PATH } from '../auth/auth.ts';
import { AccountRoute } from './account.tsx';
import { AdminRoute, ClassesRoute, PeopleRoute, PersonRoute } from './admin.tsx';
import { AuthCallbackRoute } from './auth-callback.tsx';
import { CourseRoute, CoursesRoute, ItemRoute } from './courses.tsx';
import { HomePage } from './home.tsx';
import { NotesRoute } from './notes.tsx';
import { NotFoundPage } from './not-found.tsx';
import { PrivacyPage } from './privacy.tsx';
import { RootLayout } from './root.tsx';
import { SupportRoute } from './support.tsx';

export interface RouterOptions {
  /** Leaves the site, for Cognito's pages. Tests replace it. */
  navigate?: (url: string) => void;
}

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
    component: () => <NotesRoute navigate={navigate} />,
  });

  const accountRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/account',
    component: () => <AccountRoute navigate={navigate} />,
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

  const supportRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/support',
    component: () => <SupportRoute navigate={navigate} />,
  });

  const coursesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/courses',
    component: () => <CoursesRoute navigate={navigate} />,
  });

  const courseRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/courses/$classId/$yearId',
    component: function OneCourse() {
      const { classId, yearId } = courseRoute.useParams();
      return <CourseRoute navigate={navigate} classId={classId} yearId={yearId} />;
    },
  });

  const textRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/courses/$classId/$yearId/items/$itemId',
    component: function OneText() {
      const { classId, yearId, itemId } = textRoute.useParams();
      return <ItemRoute navigate={navigate} classId={classId} yearId={yearId} itemId={itemId} />;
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
    adminRoute,
    peopleRoute,
    personRoute,
    classesRoute,
    supportRoute,
    coursesRoute,
    courseRoute,
    textRoute,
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
