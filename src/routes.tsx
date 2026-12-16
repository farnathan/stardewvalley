import { createBrowserRouter } from "react-router-dom";
import { Layout } from "./components/Layout.tsx";
import { PlaceholderPage } from "./components/PlaceholderPage.tsx";
import { TodayPage } from "./features/today/TodayPage.tsx";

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
        {
          path: "/aldeoes",
          element: <PlaceholderPage title="Aldeões" phase={1}>Aniversários e presentes; corações na Fase 2.</PlaceholderPage>,
        },
        { path: "/aldeoes/:id", element: <PlaceholderPage title="Aldeão" phase={1} /> },
        {
          path: "/calendario",
          element: <PlaceholderPage title="Calendário" phase={1}>28 dias por estação com aniversários e festivais.</PlaceholderPage>,
        },
        {
          path: "/buscar",
          element: <PlaceholderPage title="Buscar" phase={3}>Onde conseguir, quem ama, quais pacotes usam.</PlaceholderPage>,
        },
        { path: "/cultivos", element: <PlaceholderPage title="Cultivos" phase={3} /> },
        { path: "/peixes", element: <PlaceholderPage title="Peixes" phase={3} /> },
        { path: "/colecoes", element: <PlaceholderPage title="Coleções" phase={4} /> },
        { path: "/perfeicao", element: <PlaceholderPage title="Perfeição" phase={4} /> },
        {
          path: "/config",
          element: <PlaceholderPage title="Configurações" phase={1}>Fazenda, jogadores, áreas liberadas e modo sem spoilers.</PlaceholderPage>,
        },
        { path: "*", element: <PlaceholderPage title="Página não encontrada" phase={0} /> },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL.replace(/\/$/, "") || "/" },
);
