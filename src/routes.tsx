import { createBrowserRouter, Link } from "react-router-dom";
import { RouteErrorScreen } from "./components/ErrorScreens.tsx";
import { Layout } from "./components/Layout.tsx";
import { TodayPage } from "./features/today/TodayPage.tsx";

/**
 * Uma rota por módulo (docs/PROJETO.md, "Telas e navegação").
 * O Hoje vem no pacote inicial; as outras telas carregam quando abrem
 * (o service worker guarda todas para funcionar offline).
 */
export const router = createBrowserRouter(
  [
    {
      element: <Layout />,
      errorElement: <RouteErrorScreen />,
      HydrateFallback: () => null,
      children: [
        { path: "/", element: <TodayPage /> },
        { path: "/pacotes", lazy: async () => ({ Component: (await import("./features/bundles/BundlesPage.tsx")).BundlesPage }) },
        { path: "/aldeoes", lazy: async () => ({ Component: (await import("./features/villagers/VillagersPage.tsx")).VillagersPage }) },
        { path: "/aldeoes/:id", lazy: async () => ({ Component: (await import("./features/villagers/VillagerPage.tsx")).VillagerPage }) },
        { path: "/calendario", lazy: async () => ({ Component: (await import("./features/calendar/CalendarPage.tsx")).CalendarPage }) },
        { path: "/buscar", lazy: async () => ({ Component: (await import("./features/search/SearchPage.tsx")).SearchPage }) },
        { path: "/cultivos", lazy: async () => ({ Component: (await import("./features/crops/CropsPage.tsx")).CropsPage }) },
        { path: "/guia", lazy: async () => ({ Component: (await import("./features/layout/LayoutGuidePage.tsx")).LayoutGuidePage }) },
        { path: "/ferramentas", lazy: async () => ({ Component: (await import("./features/tools/ToolsPage.tsx")).ToolsPage }) },
        { path: "/compras", lazy: async () => ({ Component: (await import("./features/shopping/ShoppingPage.tsx")).ShoppingPage }) },
        { path: "/barril", lazy: async () => ({ Component: (await import("./features/artisan/ArtisanPage.tsx")).ArtisanPage }) },
        { path: "/areas", lazy: async () => ({ Component: (await import("./features/areas/AreasPage.tsx")).AreasPage }) },
        { path: "/peixes", lazy: async () => ({ Component: (await import("./features/fish/FishPage.tsx")).FishPage }) },
        { path: "/colecoes", lazy: async () => ({ Component: (await import("./features/collections/CollectionsPage.tsx")).CollectionsPage }) },
        { path: "/perfeicao", lazy: async () => ({ Component: (await import("./features/perfection/PerfectionPage.tsx")).PerfectionPage }) },
        { path: "/config", lazy: async () => ({ Component: (await import("./features/config/ConfigPage.tsx")).ConfigPage }) },
        {
          path: "*",
          element: (
            <section className="space-y-3">
              <h1 className="text-2xl font-bold text-leaf-dark">Página não encontrada</h1>
              <Link to="/" className="font-semibold text-leaf underline">
                Voltar para Hoje
              </Link>
            </section>
          ),
        },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL.replace(/\/$/, "") || "/" },
);
