/** Todas as escritas no progresso. Cada uma corresponde a um toque na tela. */
import {
  addDays,
  FIRST_DATE,
  isValidDate,
  pruneForecasts,
  setTomorrowWeather,
  toIndex,
  type GameDate,
  type Weather,
} from "../lib/calendar.ts";
import type { Bundle, Villager } from "../data/schema.ts";
import { bundleStatus, fillBundle, toggleDelivered } from "../lib/bundles.ts";
import { MAX_PLAYERS, PLAYER_COLORS, progressOwner, type Tracked } from "../lib/coop.ts";
import { toggledDone, type Repeat } from "../lib/notes.ts";
import { canLiveWith, clampHearts, giveGift, MAX_HEARTS, undoTodayGift } from "../lib/gifts.ts";
import type { Area } from "../lib/spoilers.ts";
import type { LuckChoice } from "../lib/luck.ts";
import { db as defaultDb, FARM_OWNER, type CollectionEntry, type CompanionDB, type Friendship, type FruitTreePlanting, type LayoutArea, type Planting, type Player, type Settings } from "./db.ts";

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
  await db.transaction("rw", [db.farms, db.players, db.settings, db.bundleProgress, db.friendships, db.notes, db.collections, db.plantings, db.layoutAreas, db.fruitTrees], async () => {
    await db.players.where("farmId").equals(farmId).delete();
    await db.fruitTrees.where("farmId").equals(farmId).delete();
    await db.plantings.where("farmId").equals(farmId).delete();
    await db.layoutAreas.where("farmId").equals(farmId).delete();
    await db.collections.where("farmId").equals(farmId).delete();
    await db.bundleProgress.where("farmId").equals(farmId).delete();
    await db.friendships.where("farmId").equals(farmId).delete();
    await db.notes.where("farmId").equals(farmId).delete();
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
    // a hora marcada vale só para o dia em que foi marcada
    await db.farms.update(farmId, { date, forecasts: pruneForecasts(farm.forecasts, date), time: null });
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

/** Hora do jogo agora (HHMM), ou null para "não sei / qualquer hora". */
export async function setGameTime(farmId: number, time: number | null, db: CompanionDB = defaultDb): Promise<void> {
  if (time !== null && (!Number.isInteger(time) || time < 600 || time > 2600)) throw new Error("Hora inválida");
  await db.farms.update(farmId, { time });
}

/** Sorte do dia vista na TV (do jogador ativo); tocar de novo na mesma apaga. */
export async function setTodayLuck(
  farmId: number,
  activePlayerId: number | null,
  level: LuckChoice | null,
  db: CompanionDB = defaultDb,
): Promise<void> {
  const playerId = progressOwner("luck", activePlayerId)!;
  await db.transaction("rw", db.farms, db.players, async () => {
    const farm = await db.farms.get(farmId);
    if (!farm) return;
    await db.players.update(playerId, { luck: level ? { day: toIndex(farm.date), level } : null });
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

/**
 * Remove um jogador (a fazenda sempre fica com pelo menos um), com as amizades dele.
 * As notas em que ele era responsável ficam sem responsável.
 */
export async function removePlayer(playerId: number, db: CompanionDB = defaultDb): Promise<void> {
  await db.transaction("rw", [db.players, db.settings, db.friendships, db.notes, db.collections], async () => {
    const p = await db.players.get(playerId);
    if (!p) return;
    const others = (await db.players.where("farmId").equals(p.farmId).sortBy("order")).filter((x) => x.id !== playerId);
    if (others.length === 0) return;
    await db.players.delete(playerId);
    await db.friendships.where("playerId").equals(playerId).delete();
    await db.collections.where("playerId").equals(playerId).delete();
    await db.notes.where("playerId").equals(playerId).modify({ playerId: null });
    if (p.isMe) await db.players.update(others[0].id, { isMe: true });
    const s = await db.settings.get("app");
    if (s?.activePlayerId === playerId) await db.settings.update("app", { activePlayerId: others[0].id });
  });
}

export async function setSpoilerFree(on: boolean, db: CompanionDB = defaultDb): Promise<void> {
  await db.settings.update("app", { spoilerFree: on });
}

export async function setTheme(theme: "auto" | "light" | "dark", db: CompanionDB = defaultDb): Promise<void> {
  await db.settings.update("app", { theme });
}

export async function setShowImages(on: boolean, db: CompanionDB = defaultDb): Promise<void> {
  await db.settings.update("app", { showImages: on });
}

// ---------------------------------------------------------------- pacotes (da fazenda)

/** Toque num item do pacote: entrega ou desfaz. Devolve se o toque concluiu o pacote. */
export async function toggleBundleItem(
  farmId: number,
  bundle: Bundle,
  index: number,
  db: CompanionDB = defaultDb,
): Promise<{ completedNow: boolean }> {
  progressOwner("bundles", null); // da fazenda: vale para todos os jogadores
  return db.transaction("rw", db.bundleProgress, async () => {
    const cur = await db.bundleProgress.get([farmId, bundle.id]);
    const before = bundleStatus(bundle, cur);
    const delivered = toggleDelivered(bundle, cur?.delivered ?? [], index);
    const next = { farmId, bundleId: bundle.id, delivered, paid: cur?.paid ?? false };
    await db.bundleProgress.put(next);
    return { completedNow: !before.complete && bundleStatus(bundle, next).complete };
  });
}

/** Um toque conclui o pacote (cofre: pago; outros: preenche as vagas). */
export async function completeBundle(farmId: number, bundle: Bundle, db: CompanionDB = defaultDb): Promise<void> {
  await db.transaction("rw", db.bundleProgress, async () => {
    const cur = await db.bundleProgress.get([farmId, bundle.id]);
    await db.bundleProgress.put({
      farmId,
      bundleId: bundle.id,
      delivered: bundle.goldCost ? [] : fillBundle(bundle, cur?.delivered ?? []),
      paid: bundle.goldCost ? true : (cur?.paid ?? false),
    });
  });
}

export async function resetBundle(farmId: number, bundleId: string, db: CompanionDB = defaultDb): Promise<void> {
  await db.bundleProgress.delete([farmId, bundleId]);
}

// ---------------------------------------------------------------- presentes e corações (por jogador)

function emptyFriendship(farmId: number, playerId: number, villagerId: string): Friendship {
  return { farmId, playerId, villagerId, hearts: 0, gifts: [], heartsLog: [] };
}

/**
 * Toque num presente: registra para o jogador ativo, se as regras deixarem
 * (1 por dia, 2 por semana, aniversário sempre).
 */
export async function giveGiftTo(
  farmId: number,
  activePlayerId: number | null,
  villager: Villager,
  itemId: string,
  db: CompanionDB = defaultDb,
): Promise<{ ok: true } | { ok: false; reason: "today" | "week" }> {
  const playerId = progressOwner("friendships", activePlayerId)!;
  return db.transaction("rw", db.farms, db.friendships, db.players, async () => {
    const farm = await db.farms.get(farmId);
    if (!farm) throw new Error("Fazenda não encontrada");
    const cur = (await db.friendships.get([farmId, playerId, villager.id])) ?? emptyFriendship(farmId, playerId, villager.id);
    const isSpouse = (await db.players.get(playerId))?.spouseId === villager.id;
    const r = giveGift(cur.gifts, farm.date, villager, itemId, { isSpouse });
    if (!r.ok) return r;
    await db.friendships.put({ ...cur, gifts: r.log });
    return { ok: true as const };
  });
}

/** Desfaz o presente de hoje do jogador ativo para o aldeão. */
export async function undoGift(farmId: number, activePlayerId: number | null, villagerId: string, db: CompanionDB = defaultDb) {
  const playerId = progressOwner("friendships", activePlayerId)!;
  await db.transaction("rw", db.farms, db.friendships, async () => {
    const farm = await db.farms.get(farmId);
    const cur = await db.friendships.get([farmId, playerId, villagerId]);
    if (!farm || !cur) return;
    await db.friendships.put({ ...cur, gifts: undoTodayGift(cur.gifts, farm.date) });
  });
}

/** Marca os corações do jogador ativo com o aldeão (e guarda no histórico). */
export async function setHearts(
  farmId: number,
  activePlayerId: number | null,
  villager: Villager,
  hearts: number,
  db: CompanionDB = defaultDb,
): Promise<void> {
  const playerId = progressOwner("friendships", activePlayerId)!;
  await db.transaction("rw", db.farms, db.friendships, db.players, async () => {
    const farm = await db.farms.get(farmId);
    if (!farm) return;
    const cur = (await db.friendships.get([farmId, playerId, villager.id])) ?? emptyFriendship(farmId, playerId, villager.id);
    const isSpouse = (await db.players.get(playerId))?.spouseId === villager.id;
    const value = clampHearts(hearts, { isSpouse });
    if (value === cur.hearts) return;
    const day = toIndex(farm.date);
    // várias mudanças no mesmo dia viram um registro só
    const log = cur.heartsLog.filter((h) => h.day !== day);
    await db.friendships.put({ ...cur, hearts: value, heartsLog: [...log, { day, hearts: value }].slice(-30) });
  });
}

// ---------------------------------------------------------------- notas (da fazenda)

export async function addNote(
  farmId: number,
  day: number,
  text: string,
  playerId: number | null,
  db: CompanionDB = defaultDb,
  repeat: Repeat | null = null,
): Promise<number | null> {
  const t = text.trim();
  if (!t) return null;
  return db.notes.add({
    farmId,
    day,
    text: t.slice(0, 200),
    playerId,
    done: false,
    createdAt: Date.now(),
    ...(repeat ? { repeat, doneOn: [] } : {}),
  } as Parameters<typeof db.notes.add>[0]);
}

/** Marca/desmarca a nota; nas repetidas, só a ocorrência do dia `day`. */
export async function toggleNote(noteId: number, db: CompanionDB = defaultDb, day?: number): Promise<void> {
  await db.transaction("rw", db.notes, async () => {
    const n = await db.notes.get(noteId);
    if (n) await db.notes.update(noteId, toggledDone(n, day ?? n.day));
  });
}

export async function updateNote(
  noteId: number,
  changes: { text?: string; playerId?: number | null },
  db: CompanionDB = defaultDb,
): Promise<void> {
  const next: { text?: string; playerId?: number | null } = { ...changes };
  if (next.text !== undefined) {
    next.text = next.text.trim().slice(0, 200);
    if (!next.text) return deleteNote(noteId, db);
  }
  await db.notes.update(noteId, next);
}

export async function deleteNote(noteId: number, db: CompanionDB = defaultDb): Promise<void> {
  await db.notes.delete(noteId);
}

// ---------------------------------------------------------------- coleções

const COLLECTION_SCOPE = {
  fish: "fish",
  shipped: "shipped",
  cooked: "recipes",
  crafted: "recipes",
  museum: "museum",
  farmStat: "farmStats",
  playerStat: "playerStats",
} as const satisfies Record<CollectionEntry["kind"], Tracked>;

/** Toque num item da coleção: marca ou desmarca (peixe pescado vai para o jogador ativo). */
export async function toggleCollected(
  farmId: number,
  activePlayerId: number | null,
  kind: CollectionEntry["kind"],
  itemId: string,
  db: CompanionDB = defaultDb,
): Promise<boolean> {
  const owner = progressOwner(COLLECTION_SCOPE[kind], activePlayerId) ?? FARM_OWNER;
  return db.transaction("rw", db.collections, async () => {
    const key: [number, number, string, string] = [farmId, owner, kind, itemId];
    if (await db.collections.get(key)) {
      await db.collections.delete(key);
      return false;
    }
    await db.collections.put({ farmId, playerId: owner, kind, itemId, quantity: 1 });
    return true;
  });
}

/** Contador (obeliscos, nível de habilidade, Frutas-estrela...): grava o valor; 0 apaga. */
export async function setStat(
  farmId: number,
  activePlayerId: number | null,
  kind: "farmStat" | "playerStat",
  key: string,
  value: number,
  db: CompanionDB = defaultDb,
): Promise<void> {
  const owner = progressOwner(COLLECTION_SCOPE[kind], activePlayerId) ?? FARM_OWNER;
  const k: [number, number, string, string] = [farmId, owner, kind, key];
  const v = Math.max(0, Math.round(value));
  if (v === 0) await db.collections.delete(k);
  else await db.collections.put({ farmId, playerId: owner, kind, itemId: key, quantity: v });
}

// ---------------------------------------------------------------- nomes corrigidos

/** Grava (ou apaga, com texto vazio) a correção de nome de um item. */
export async function setNameFix(key: string, namePt: string, db: CompanionDB = defaultDb): Promise<void> {
  const name = namePt.trim().slice(0, 60);
  if (name) await db.nameFixes.put({ key, namePt: name });
  else await db.nameFixes.delete(key);
}

// ---------------------------------------------------------------- casamento (por jogador)

/**
 * Marca (ou desfaz, com null) o casamento do jogador ativo com um aldeão casável.
 * Cada aldeão só casa com um jogador (wiki, Multiplayer). Ao desfazer, os corações
 * acima de 10 voltam para 10.
 */
export async function setSpouse(
  farmId: number,
  activePlayerId: number | null,
  villager: Villager | null,
  db: CompanionDB = defaultDb,
): Promise<{ ok: true } | { ok: false; reason: "taken" | "notMarriageable"; byPlayerId?: number }> {
  const playerId = progressOwner("friendships", activePlayerId)!;
  if (villager && !canLiveWith(villager)) return { ok: false, reason: "notMarriageable" };
  return db.transaction("rw", db.players, db.friendships, async () => {
    if (villager) {
      const taken = (await db.players.where("farmId").equals(farmId).toArray()).find((p) => p.id !== playerId && p.spouseId === villager.id);
      if (taken) return { ok: false as const, reason: "taken" as const, byPlayerId: taken.id };
    }
    const previous = (await db.players.get(playerId))?.spouseId ?? null;
    await db.players.update(playerId, { spouseId: villager?.id ?? null });
    if (previous && previous !== villager?.id) {
      const f = await db.friendships.get([farmId, playerId, previous]);
      if (f && f.hearts > MAX_HEARTS) await db.friendships.put({ ...f, hearts: MAX_HEARTS });
    }
    return { ok: true as const };
  });
}

// ---------------------------------------------------------------- plantios (da fazenda)

export async function addPlanting(
  farmId: number,
  p: Pick<Planting, "cropId" | "tiles" | "plantedDay" | "fertilizer" | "agriculturist" | "greenhouse">,
  db: CompanionDB = defaultDb,
): Promise<number> {
  progressOwner("plantings", null);
  return db.plantings.add({ ...p, farmId, tiles: Math.max(1, Math.round(p.tiles)), lastHarvestDay: null, createdAt: Date.now() } as Planting);
}

/** "Colhi": quem rebrota guarda o dia da colheita; os outros saem da lista. */
export async function harvestPlanting(id: number, day: number, regrows: boolean, db: CompanionDB = defaultDb): Promise<void> {
  if (regrows) await db.plantings.update(id, { lastHarvestDay: day });
  else await db.plantings.delete(id);
}

export async function deletePlanting(id: number, db: CompanionDB = defaultDb): Promise<void> {
  await db.plantings.delete(id);
}

/** "Limpar": apaga de uma vez os plantios que morreram na virada da estação. */
export async function deletePlantings(ids: readonly number[], db: CompanionDB = defaultDb): Promise<void> {
  await db.plantings.bulkDelete([...ids]);
}

// ---------------------------------------------------------------- áreas do Guia de layout (da fazenda)

export async function saveLayoutArea(
  farmId: number,
  a: Omit<LayoutArea, "id" | "farmId" | "createdAt">,
  db: CompanionDB = defaultDb,
): Promise<number> {
  progressOwner("layoutAreas", null);
  const name = a.name.trim().slice(0, 40) || `${a.width}×${a.height}`;
  return db.layoutAreas.add({ ...a, name, farmId, createdAt: Date.now() } as LayoutArea);
}

/** Registra mudas plantadas hoje (da fazenda). */
export async function addFruitTree(
  farmId: number,
  t: Pick<FruitTreePlanting, "treeId" | "quality" | "count" | "greenhouse">,
  db: CompanionDB = defaultDb,
): Promise<number> {
  progressOwner("fruitTrees", null);
  return db.transaction("rw", db.farms, db.fruitTrees, async () => {
    const farm = await db.farms.get(farmId);
    if (!farm) throw new Error("Fazenda não encontrada");
    return db.fruitTrees.add({ ...t, farmId, plantedDay: toIndex(farm.date), createdAt: Date.now() } as FruitTreePlanting);
  });
}

export async function deleteFruitTree(id: number, db: CompanionDB = defaultDb): Promise<void> {
  await db.fruitTrees.delete(id);
}

export async function deleteLayoutArea(id: number, db: CompanionDB = defaultDb): Promise<void> {
  await db.layoutAreas.delete(id);
}
