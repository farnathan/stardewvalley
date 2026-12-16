/**
 * Estado da fazenda ativa para as telas, lido do Dexie com useLiveQuery:
 * qualquer marcação atualiza as telas sozinha, sem biblioteca de estado.
 */
import { useLiveQuery } from "dexie-react-hooks";
import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import type { SpoilerContext } from "../lib/spoilers.ts";
import { ensureSetup } from "./actions.ts";
import { db, type Farm, type Player, type Settings } from "./db.ts";

export interface AppState {
  settings: Settings;
  farm: Farm;
  farms: Farm[];
  players: Player[];
  activePlayer: Player | null;
  spoilers: SpoilerContext;
}

const Ctx = createContext<AppState | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    void ensureSetup();
  }, []);

  const state = useLiveQuery(async () => {
    const settings = await db.settings.get("app");
    if (!settings?.activeFarmId) return null;
    const farm = await db.farms.get(settings.activeFarmId);
    if (!farm) return null;
    const [farms, players] = await Promise.all([
      db.farms.toArray(),
      db.players.where("farmId").equals(farm.id).sortBy("order"),
    ]);
    return { settings, farm, farms, players };
  });

  const value = useMemo<AppState | null>(() => {
    if (!state) return null;
    const { settings, farm, farms, players } = state;
    return {
      settings,
      farm,
      farms,
      players,
      activePlayer: players.find((p) => p.id === settings.activePlayerId) ?? players[0] ?? null,
      spoilers: { enabled: settings.spoilerFree, unlockedAreas: farm.unlockedAreas, date: farm.date },
    };
  }, [state]);

  if (!value) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-cream text-soil-light" role="status">
        Carregando a fazenda…
      </div>
    );
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppState(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAppState fora do AppStateProvider");
  return v;
}
