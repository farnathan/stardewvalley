import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router-dom";
import { AppErrorBoundary } from "./components/ErrorScreens.tsx";
import { AppStateProvider } from "./db/AppState.tsx";
import { persistentStorageStatus } from "./lib/storage.ts";
import "./index.css";
import { router } from "./routes.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppErrorBoundary>
      <AppStateProvider>
        <RouterProvider router={router} />
      </AppStateProvider>
    </AppErrorBoundary>
  </StrictMode>,
);

// pede armazenamento permanente logo na abertura (o resultado aparece em Configurações)
void persistentStorageStatus();
