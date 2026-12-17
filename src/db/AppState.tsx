/**
 * Estado da fazenda ativa para as telas, lido do Dexie com useLiveQuery:
 * qualquer marcação atualiza as telas sozinha, sem biblioteca de estado.
 */
import { useLiveQuery } from "dexie-react-hooks";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { DatabaseErrorScreen } from "../components/ErrorScreens.tsx";
import { trackChanges } from "./changeTracking.ts";
import { setNameFixes } from "../lib/names.ts";
import type { SpoilerContext } from "../lib/spoilers.ts";
import { ensureSetup } from "./actions.ts";
import { db, FARM_OWNER, type BundleProgress, type CollectionEntry, type Farm, type Friendship, type Note, type Planting, type Player, type Settings } from "./db.ts";

export interface AppState {
  settings: Settings;
  farm: Farm;
  farms: Farm[];
  players: Player[];
  activePlayer: Player | null;
  spoilers: SpoilerContext;
  /** Pacotes da fazenda, por bundleId. */
  bundleProgress: ReadonlyMap<string, BundleProgress>;
  /** Amizades do jogador ativo, por villagerId. */
  friendships: ReadonlyMap<string, Friendship>;
  /** Notas da fazenda, em ordem de dia. */
  notes: Note[];
  /** Coleções do jogador ativo e da fazenda: kind -> itemIds marcados. */
  collected: ReadonlyMap<CollectionEntry["kind"], ReadonlySet<string>>;
  /** Contadores do jogador ativo e da fazenda: "playerStat|skill:farming" -> 7. */
  quantities: ReadonlyMap<string, number>;
  /** Plantios registrados da fazenda. */
  plantings: Planting[];
}

const Ctx = createContext<AppState | null>(null);

let tracking = false;

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    ensureSetup()
      .then(() => {
        // depois da criação da fazenda inicial: só marcações do usuário contam para o lembrete de backup
        if (!tracking) {
          tracking = true;
          try {
            trackChanges(db, localStorage);
          } catch {
            /* sem localStorage */
          }
        }
      })
      .catch(setError);
  }, []);

  const state = useLiveQuery(async () => {
    const settings = await db.settings.get("app");
    if (!settings?.activeFarmId) return null;
    const farm = await db.farms.get(settings.activeFarmId);
    if (!farm) return null;
    const [farms, players, bundleProgress, notes, plantings] = await Promise.all([
      db.farms.toArray(),
      db.players.where("farmId").equals(farm.id).sortBy("order"),
      db.bundleProgress.where("farmId").equals(farm.id).toArray(),
      db.notes.where("farmId").equals(farm.id).sortBy("day"),
      db.plantings.where("farmId").equals(farm.id).toArray(),
    ]);
    const activePlayer = players.find((p) => p.id === settings.activePlayerId) ?? players[0] ?? null;
    const friendships = activePlayer
      ? await db.friendships.where("[farmId+playerId]").equals([farm.id, activePlayer.id]).toArray()
      : [];
    const collections = await db.collections
      .where("[farmId+playerId]")
      .anyOf([[farm.id, FARM_OWNER], ...(activePlayer ? [[farm.id, activePlayer.id]] : [])])
      .toArray();
    const nameFixes = await db.nameFixes.toArray();
    return { settings, farm, farms, players, activePlayer, bundleProgress, notes, friendships, collections, nameFixes, plantings };
  });

  const value = useMemo<AppState | null>(() => {
    if (!state) return null;
    const { settings, farm, farms, players, activePlayer, bundleProgress, notes, friendships, collections, nameFixes, plantings } = state;
    // aplicado antes de desenhar as telas (itemName lê daqui)
    setNameFixes(new Map(nameFixes.map((f) => [f.key, f.namePt])));
    const collected = new Map<CollectionEntry["kind"], Set<string>>();
    const quantities = new Map<string, number>();
    for (const c of collections) {
      quantities.set(`${c.kind}|${c.itemId}`, c.quantity);
      if (!collected.has(c.kind)) collected.set(c.kind, new Set());
      collected.get(c.kind)!.add(c.itemId);
    }
    return {
      settings,
      farm,
      farms,
      players,
      activePlayer,
      spoilers: { enabled: settings.spoilerFree, unlockedAreas: farm.unlockedAreas, date: farm.date },
      bundleProgress: new Map(bundleProgress.map((b) => [b.bundleId, b])),
      friendships: new Map(friendships.map((f) => [f.villagerId, f])),
      notes,
      collected,
      quantities,
      plantings,
    };
  }, [state]);

  // tema escolhido em Configurações (padrão: segue o aparelho)
  const theme = value?.settings.theme ?? "auto";
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  if (error) return <DatabaseErrorScreen error={error} />;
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
