import { createBrowserRouter } from "react-router-dom";
import { Layout } from "./components/Layout.tsx";
import { PlaceholderPage } from "./components/PlaceholderPage.tsx";
import { CalendarPage } from "./features/calendar/CalendarPage.tsx";
import { ConfigPage } from "./features/config/ConfigPage.tsx";
import { TodayPage } from "./features/today/TodayPage.tsx";
import { VillagerPage } from "./features/villagers/VillagerPage.tsx";
import { VillagersPage } from "./features/villagers/VillagersPage.tsx";

/** Uma rota por módulo (docs/PROJETO.md, "Telas e navegação"). */
export const router = createBrowserRouter(
  [
    {
      element: <Layout />,
      children: [
        { path: "/", element: <TodayPage /> },
        {
          path: "/pacotes",
          element: <PlaceholderPage title="Pacotes" phase={2}>Salas em abas, cada pacote com barra de progresso.</PlaceholderPage>,
        },
        { path: "/aldeoes", element: <VillagersPage /> },
        { path: "/aldeoes/:id", element: <VillagerPage /> },
        { path: "/calendario", element: <CalendarPage /> },
        {
          path: "/buscar",
          element: <PlaceholderPage title="Buscar" phase={3}>Onde conseguir, quem ama, quais pacotes usam.</PlaceholderPage>,
        },
        { path: "/cultivos", element: <PlaceholderPage title="Cultivos" phase={3} /> },
        { path: "/peixes", element: <PlaceholderPage title="Peixes" phase={3} /> },
        { path: "/colecoes", element: <PlaceholderPage title="Coleções" phase={4} /> },
        { path: "/perfeicao", element: <PlaceholderPage title="Perfeição" phase={4} /> },
        { path: "/config", element: <ConfigPage /> },
        { path: "*", element: <PlaceholderPage title="Página não encontrada" phase={0} /> },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL.replace(/\/$/, "") || "/" },
);
