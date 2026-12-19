import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { Layout } from "./components/Layout";
import { RequireAuth } from "./components/RequireAuth";
import { Home } from "./pages/Home";
import { Login } from "./pages/Login";
import "./styles.css";

// The marketing page loads fast; the map-heavy app pages load on demand.
const Explorer = lazy(() => import("./pages/Explorer").then((m) => ({ default: m.Explorer })));
const Bids = lazy(() => import("./pages/Bids").then((m) => ({ default: m.Bids })));
const Sources = lazy(() => import("./pages/Sources").then((m) => ({ default: m.Sources })));
const Pricing = lazy(() => import("./pages/Billing").then((m) => ({ default: m.Pricing })));
const BillingSettings = lazy(() =>
  import("./pages/Billing").then((m) => ({ default: m.BillingSettings })),
);
const TeamSettings = lazy(() => import("./pages/Team").then((m) => ({ default: m.TeamSettings })));

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
});

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: "/", element: <Home /> },
      { path: "/explorer", element: <Explorer /> },
      { path: "/bids", element: <Bids /> },
      { path: "/sources", element: <Sources /> },
      { path: "/pricing", element: <Pricing /> },
      { path: "/login", element: <Login /> },
      {
        element: <RequireAuth />,
        children: [
          { path: "/settings/team", element: <TeamSettings /> },
          { path: "/settings/billing", element: <BillingSettings /> },
        ],
      },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Suspense fallback={null}>
        <RouterProvider router={router} />
      </Suspense>
    </QueryClientProvider>
  </StrictMode>,
);
