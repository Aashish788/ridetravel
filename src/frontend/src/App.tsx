import { AuthenticatedApp } from "@/components/Auth";
import { Layout, pillButtonClass } from "@/components/Layout";
import { Toaster } from "@/components/ui/sonner";
import BrowsePage from "@/pages/BrowsePage";
import PublishPage from "@/pages/PublishPage";
import RideDetailPage from "@/pages/RideDetailPage";
import TripsPage from "@/pages/TripsPage";
import {
  Outlet,
  RouterProvider,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import type { ReactNode } from "react";

function PrivateArea({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <AuthenticatedApp
      title={title}
      description={description}
      className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center gap-5 px-6 py-24 text-center"
      buttonClassName={pillButtonClass}
    >
      {children}
    </AuthenticatedApp>
  );
}

const rootRoute = createRootRoute({
  component: () => (
    <Layout>
      <Outlet />
      <Toaster position="bottom-center" />
    </Layout>
  ),
});

const browseRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: BrowsePage,
});

const rideDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/rides/$rideId",
  component: RideDetailPage,
});

const publishRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/publish",
  component: () => (
    <PrivateArea
      title="Sign in to publish a ride"
      description="Share your empty seats with travellers heading your way."
    >
      <PublishPage />
    </PrivateArea>
  ),
});

const tripsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/trips",
  component: () => (
    <PrivateArea
      title="Sign in to see your trips"
      description="Your published rides and seat requests, all in one place."
    >
      <TripsPage />
    </PrivateArea>
  ),
});

const routeTree = rootRoute.addChildren([
  browseRoute,
  rideDetailRoute,
  publishRoute,
  tripsRoute,
]);

const router = createRouter({ routeTree, scrollRestoration: true });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

export default function App() {
  return <RouterProvider router={router} />;
}
