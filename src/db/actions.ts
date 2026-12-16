/** Todas as escritas no progresso. Cada uma corresponde a um toque na tela. */
import {
  addDays,
  FIRST_DATE,
  isValidDate,
  pruneForecasts,
  setTomorrowWeather,
  type GameDate,
  type Weather,
} from "../lib/calendar.ts";
import { MAX_PLAYERS, PLAYER_COLORS } from "../lib/coop.ts";
import type { Area } from "../lib/spoilers.ts";
import { db as defaultDb, type CompanionDB, type Player, type Settings } from "./db.ts";

const DEFAULT_SETTINGS: Settings = {
  key: "app",
  language: "pt-BR",
  spoilerFree: true,
  activeFarmId: null,
  activePlayerId: null,
};

/**
 * Primeira abertura: cria uma fazenda em Primavera 1 do Ano 1 com dois jogadores,
 * para o site já ajudar sem configurar nada. Não faz nada se já existir alguma.
 */
export async function ensureSetup(db: CompanionDB = defaultDb): Promise<void> {
  await db.transaction("rw", db.farms, db.players, db.settings, async () => {
    let settings = await db.settings.get("app");
    if (!settings) {
      settings = { ...DEFAULT_SETTINGS };
      await db.settings.put(settings);
    }
    if ((await db.farms.count()) === 0) {
      await createFarmInTx(db, "Minha fazenda", ["Você", "Jogador 2"]);
      return;
    }
    // fazenda ou jogador ativo apagados: escolhe outro
    const farm = settings.activeFarmId ? await db.farms.get(settings.activeFarmId) : undefined;
    const farmId = farm?.id ?? (await db.farms.toCollection().first())!.id;
    const players = await db.players.where("farmId").equals(farmId).sortBy("order");
    const activeOk = players.some((p) => p.id === settings!.activePlayerId);
    if (farmId !== settings.activeFarmId || !activeOk) {
      await db.settings.update("app", {
        activeFarmId: farmId,
        activePlayerId: activeOk ? settings.activePlayerId : ((players.find((p) => p.isMe) ?? players[0])?.id ?? null),
      });
    }
  });
}

async function createFarmInTx(db: CompanionDB, name: string, playerNames: string[]): Promise<number> {
  const farmId = await db.farms.add({
    name,
    date: { ...FIRST_DATE },
    forecasts: {},
    unlockedAreas: [],
    createdAt: Date.now(),
  } as Parameters<typeof db.farms.add>[0]);
  const ids: number[] = [];
  for (const [i, n] of playerNames.entries()) {
    ids.push(
      await db.players.add({ farmId, name: n, color: PLAYER_COLORS[i % PLAYER_COLORS.length], isMe: i === 0, order: i } as Parameters<
        typeof db.players.add
      >[0]),
    );
  }
  await db.settings.update("app", { activeFarmId: farmId, activePlayerId: ids[0] ?? null });
  return farmId;
}

export async function createFarm(name: string, db: CompanionDB = defaultDb): Promise<number> {
  return db.transaction("rw", db.farms, db.players, db.settings, () =>
    createFarmInTx(db, name.trim() || "Nova fazenda", ["Você", "Jogador 2"]),
  );
}

export async function deleteFarm(farmId: number, db: CompanionDB = defaultDb): Promise<void> {
  await db.transaction("rw", db.farms, db.players, db.settings, async () => {
    await db.players.where("farmId").equals(farmId).delete();
    await db.farms.delete(farmId);
  });
  await ensureSetup(db);
}

export async function setActiveFarm(farmId: number, db: CompanionDB = defaultDb): Promise<void> {
  const players = await db.players.where("farmId").equals(farmId).sortBy("order");
  await db.settings.update("app", {
    activeFarmId: farmId,
    activePlayerId: (players.find((p) => p.isMe) ?? players[0])?.id ?? null,
  });
}

export async function renameFarm(farmId: number, name: string, db: CompanionDB = defaultDb): Promise<void> {
  if (name.trim()) await db.farms.update(farmId, { name: name.trim() });
}

// ---------------------------------------------------------------- data e clima

/** +1 ou −1 dia. Inverno 28 + 1 = Primavera 1 do ano seguinte (calendar.ts). */
export async function shiftDay(farmId: number, delta: number, db: CompanionDB = defaultDb): Promise<GameDate | null> {
  return db.transaction("rw", db.farms, async () => {
    const farm = await db.farms.get(farmId);
    if (!farm) return null;
    const date = addDays(farm.date, delta);
    await db.farms.update(farmId, { date, forecasts: pruneForecasts(farm.forecasts, date) });
    return date;
  });
}

/** Ajusta a data direto (para começar o site no meio do jogo). Aceita só a parte que mudou. */
export async function setDate(farmId: number, change: Partial<GameDate>, db: CompanionDB = defaultDb): Promise<void> {
  await db.transaction("rw", db.farms, async () => {
    const farm = await db.farms.get(farmId);
    if (!farm) return;
    const date = { ...farm.date, ...change };
    if (!isValidDate(date)) throw new Error("Data inválida");
    await db.farms.update(farmId, { date });
  });
}

/** Toque no clima de amanhã; tocar de novo no mesmo clima apaga. */
export async function setTomorrowForecast(farmId: number, weather: Weather | null, db: CompanionDB = defaultDb): Promise<void> {
  await db.transaction("rw", db.farms, async () => {
    const farm = await db.farms.get(farmId);
    if (!farm) return;
    await db.farms.update(farmId, { forecasts: setTomorrowWeather(farm.forecasts, farm.date, weather) });
  });
}

export async function toggleArea(farmId: number, area: Area, db: CompanionDB = defaultDb): Promise<void> {
  await db.transaction("rw", db.farms, async () => {
    const farm = await db.farms.get(farmId);
    if (!farm) return;
    const unlockedAreas = farm.unlockedAreas.includes(area)
      ? farm.unlockedAreas.filter((a) => a !== area)
      : [...farm.unlockedAreas, area];
    await db.farms.update(farmId, { unlockedAreas });
  });
}

// ---------------------------------------------------------------- jogadores e ajustes

export async function setActivePlayer(playerId: number, db: CompanionDB = defaultDb): Promise<void> {
  await db.settings.update("app", { activePlayerId: playerId });
}

export async function addPlayer(farmId: number, db: CompanionDB = defaultDb): Promise<number | null> {
  return db.transaction("rw", db.players, async () => {
    const players = await db.players.where("farmId").equals(farmId).toArray();
    if (players.length >= MAX_PLAYERS) return null;
    const used = new Set(players.map((p) => p.color));
    return db.players.add({
      farmId,
      name: `Jogador ${players.length + 1}`,
      color: PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[0],
      isMe: false,
      order: Math.max(-1, ...players.map((p) => p.order)) + 1,
    } as Parameters<typeof db.players.add>[0]);
  });
}

export async function updatePlayer(
  playerId: number,
  changes: Partial<Pick<Player, "name" | "color">>,
  db: CompanionDB = defaultDb,
): Promise<void> {
  const name = changes.name?.trim();
  await db.players.update(playerId, { ...changes, ...(changes.name !== undefined ? { name: name || "Jogador" } : {}) });
}

/** Marca quem é você; só um jogador por fazenda. */
export async function setMe(playerId: number, db: CompanionDB = defaultDb): Promise<void> {
  await db.transaction("rw", db.players, async () => {
    const p = await db.players.get(playerId);
    if (!p) return;
    await db.players.where("farmId").equals(p.farmId).modify((x) => {
      x.isMe = x.id === playerId;
    });
  });
}

/** Remove um jogador (a fazenda sempre fica com pelo menos um). */
export async function removePlayer(playerId: number, db: CompanionDB = defaultDb): Promise<void> {
  await db.transaction("rw", db.players, db.settings, async () => {
    const p = await db.players.get(playerId);
    if (!p) return;
    const others = (await db.players.where("farmId").equals(p.farmId).sortBy("order")).filter((x) => x.id !== playerId);
    if (others.length === 0) return;
    await db.players.delete(playerId);
    if (p.isMe) await db.players.update(others[0].id, { isMe: true });
    const s = await db.settings.get("app");
    if (s?.activePlayerId === playerId) await db.settings.update("app", { activePlayerId: others[0].id });
  });
}

export async function setSpoilerFree(on: boolean, db: CompanionDB = defaultDb): Promise<void> {
  await db.settings.update("app", { spoilerFree: on });
}
