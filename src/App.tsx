import { CookidooNotifications } from "@/components/recipes/CookidooNotifications";
import { Suspense, lazy, useLayoutEffect } from "react";
import * as Sentry from "@sentry/react";

import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createBrowserRouter,
  RouterProvider,
  Navigate,
  useOutlet,
  useLocation,
  useNavigationType,
} from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import { ThemeProvider } from "@/hooks/useTheme";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { RouteLoading } from '@/components/layout/RouteLoading';
import { PageTransition } from "@/components/layout/PageTransition";
import { OfflineBanner } from "@/components/OfflineBanner";
import { RouteError } from "@/components/RouteError";
import { Toaster } from '@/components/ui/sonner';

import { loadPage } from '@/lib/chunk-error';

function lazyPage<T extends React.ComponentType>(load: () => Promise<{ default: T }>) {
  return lazy(() => loadPage(load));
}
const Auth = lazyPage(() => import("./pages/Auth"));
const Home = lazyPage(() => import("./pages/Home"));
const Dashboard = lazyPage(() => import("./pages/Dashboard"));
const RecipeDetail = lazyPage(() => import("./pages/RecipeDetail"));
const RecipeEdit = lazyPage(() => import("./pages/RecipeEdit"));
const RecipeNew = lazyPage(() => import("./pages/RecipeNew"));
const Profile = lazyPage(() => import("./pages/Profile"));
const MealPlanning = lazyPage(() => import("./pages/MealPlanning"));
const CompositionEditor = lazyPage(() => import("./pages/CompositionEditor"));
const CompositionDetail = lazyPage(() => import("./pages/CompositionDetail"));
const NotFound = lazyPage(() => import("./pages/NotFound"));

const queryClient = new QueryClient();

// Le data router est requis par useBlocker dans RecipeEdit.
const AnimatedOutlet = () => {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  useLayoutEffect(() => {
    if (pathname === '/dashboard' && navigationType !== 'PUSH') return;
    if (window.scrollY !== 0) window.scrollTo(0, 0);
  }, [pathname, navigationType]);
  const element = useOutlet();
  return (
    <Suspense fallback={<RouteLoading label="Chargement de la page…" pathname={pathname} />}>
      <div key={pathname} className="contents">{element}</div>
    </Suspense>
  );
};

const RootLayout = () => (
  <>
    <AnimatedOutlet />
    <CookidooNotifications />
    <OfflineBanner />
  </>
);

const sentryCreateBrowserRouter = Sentry.wrapCreateBrowserRouter(createBrowserRouter);

const router = sentryCreateBrowserRouter([
  {
    element: <RootLayout />,
    errorElement: <RouteError />,
    children: [
      ...(import.meta.env.DEV ? [{
        path: "/design-system",
        lazy: async () => ({ Component: (await import("./pages/DesignSystem")).default }),
      }] : []),
      { path: "/", element: <Navigate to="/home" replace /> },
      { path: "/auth", element: <PageTransition><Auth /></PageTransition> },
      {
        path: "/home",
        element: <ProtectedRoute><PageTransition><Home /></PageTransition></ProtectedRoute>,
      },
      {
        path: "/dashboard",
        element: <ProtectedRoute><PageTransition><Dashboard /></PageTransition></ProtectedRoute>,
      },
      {
        path: "/recipes/new",
        element: <ProtectedRoute><PageTransition><RecipeNew /></PageTransition></ProtectedRoute>,
      },
      {
        path: "/recipes/:id",
        element: <ProtectedRoute><PageTransition><RecipeDetail /></PageTransition></ProtectedRoute>,
      },
      {
        path: "/recipes/:id/edit",
        element: <ProtectedRoute><PageTransition><RecipeEdit /></PageTransition></ProtectedRoute>,
      },
      {
        path: "/compositions/new",
        element: <ProtectedRoute><PageTransition><CompositionEditor /></PageTransition></ProtectedRoute>,
      },
      {
        path: "/compositions/:id/edit",
        element: <ProtectedRoute><PageTransition><CompositionEditor /></PageTransition></ProtectedRoute>,
      },
      {
        path: "/compositions/:id",
        element: <ProtectedRoute><PageTransition><CompositionDetail /></PageTransition></ProtectedRoute>,
      },
      {
        path: "/profile",
        element: <ProtectedRoute><PageTransition><Profile /></PageTransition></ProtectedRoute>,
      },
      {
        path: "/meal-planning",
        element: <ProtectedRoute><PageTransition><MealPlanning /></PageTransition></ProtectedRoute>,
      },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AuthProvider>
        <ThemeProvider>
          <RouterProvider router={router} />
          {/* Sans ce conteneur, tous les appels `toast.*` sont silencieux :
              l'action réussit mais l'utilisateur n'en voit aucune trace. */}
          <Toaster />
        </ThemeProvider>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
