import { createBrowserRouter, Link } from "react-router-dom";
import { RouteErrorScreen } from "./components/ErrorScreens.tsx";
import { Layout } from "./components/Layout.tsx";
import { BundlesPage } from "./features/bundles/BundlesPage.tsx";
import { CalendarPage } from "./features/calendar/CalendarPage.tsx";
import { CollectionsPage } from "./features/collections/CollectionsPage.tsx";
import { PerfectionPage } from "./features/perfection/PerfectionPage.tsx";
import { ConfigPage } from "./features/config/ConfigPage.tsx";
import { CropsPage } from "./features/crops/CropsPage.tsx";
import { FishPage } from "./features/fish/FishPage.tsx";
import { SearchPage } from "./features/search/SearchPage.tsx";
import { TodayPage } from "./features/today/TodayPage.tsx";
import { VillagerPage } from "./features/villagers/VillagerPage.tsx";
import { VillagersPage } from "./features/villagers/VillagersPage.tsx";

/** Uma rota por módulo (docs/PROJETO.md, "Telas e navegação"). */
export const router = createBrowserRouter(
  [
    {
      element: <Layout />,
      errorElement: <RouteErrorScreen />,
      children: [
        { path: "/", element: <TodayPage /> },
        { path: "/pacotes", element: <BundlesPage /> },
        { path: "/aldeoes", element: <VillagersPage /> },
        { path: "/aldeoes/:id", element: <VillagerPage /> },
        { path: "/calendario", element: <CalendarPage /> },
        { path: "/buscar", element: <SearchPage /> },
        { path: "/cultivos", element: <CropsPage /> },
        { path: "/peixes", element: <FishPage /> },
        { path: "/colecoes", element: <CollectionsPage /> },
        { path: "/perfeicao", element: <PerfectionPage /> },
        { path: "/config", element: <ConfigPage /> },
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
