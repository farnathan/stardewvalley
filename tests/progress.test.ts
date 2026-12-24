import "fake-indexeddb/auto";
import Dexie from "dexie";
import { beforeEach, describe, expect, it } from "vitest";
import { bundles as data, villagers } from "../src/data/index.ts";
import {
  addNote,
  completeBundle,
  deleteFarm,
  ensureSetup,
  giveGiftTo,
  removePlayer,
  setActivePlayer,
  setDate,
  setHearts,
  toggleBundleItem,
  setSpouse,
  setStat,
  toggleCollected,
  toggleNote,
  undoGift,
} from "../src/db/actions.ts";
import { exportBackup, parseBackup, restoreBackup } from "../src/db/backup.ts";
import { CompanionDB, SCHEMA_VERSION } from "../src/db/db.ts";
import { toIndex } from "../src/lib/calendar.ts";

let db: CompanionDB;
let n = 0;
let farmId: number;
let me: number;
let other: number;
beforeEach(async () => {
  db = new CompanionDB(`progress-${n++}`);
  await ensureSetup(db);
  const s = (await db.settings.get("app"))!;
  farmId = s.activeFarmId!;
  [me, other] = (await db.players.where("farmId").equals(farmId).sortBy("order")).map((p) => p.id);
});
const abigail = villagers.find((v) => v.id === "abigail")!;
const bundle = (id: string) => data.bundles.find((b) => b.id === id)!;

describe("presentes por jogador (critério de aceite)", () => {
  it("tocar em um presente marca para o jogador ativo, separado do outro jogador", async () => {
    await setDate(farmId, { season: "fall", day: 8 }, db);
    expect(await giveGiftTo(farmId, me, abigail, "(O)276", db)).toEqual({ ok: true });
    expect((await db.friendships.get([farmId, me, "abigail"]))!.gifts).toHaveLength(1);
    expect(await db.friendships.get([farmId, other, "abigail"])).toBeUndefined();
    // o outro jogador pode dar o dele no mesmo dia
    expect(await giveGiftTo(farmId, other, abigail, "(O)276", db)).toEqual({ ok: true });
  });

  it("terceiro presente na semana bloqueado, menos no aniversário; zera no domingo", async () => {
    await setDate(farmId, { season: "fall", day: 8 }, db); // segunda
    await giveGiftTo(farmId, me, abigail, "(O)276", db);
    await setDate(farmId, { day: 9 }, db);
    await giveGiftTo(farmId, me, abigail, "(O)276", db);
    await setDate(farmId, { day: 10 }, db);
    expect(await giveGiftTo(farmId, me, abigail, "(O)276", db)).toEqual({ ok: false, reason: "week" });
    await setDate(farmId, { day: 13 }, db); // aniversário
    expect(await giveGiftTo(farmId, me, abigail, "(O)276", db)).toEqual({ ok: true });
    await setDate(farmId, { day: 14 }, db); // domingo
    expect(await giveGiftTo(farmId, me, abigail, "(O)276", db)).toEqual({ ok: true });
  });

  it("um por dia; desfazer libera", async () => {
    await giveGiftTo(farmId, me, abigail, "(O)276", db);
    expect(await giveGiftTo(farmId, me, abigail, "(O)276", db)).toEqual({ ok: false, reason: "today" });
    await undoGift(farmId, me, "abigail", db);
    expect(await giveGiftTo(farmId, me, abigail, "(O)276", db)).toEqual({ ok: true });
  });

  it("sem jogador ativo não marca nada", async () => {
    await expect(giveGiftTo(farmId, null, abigail, "(O)276", db)).rejects.toThrow();
  });

  it("corações por jogador, com histórico de um registro por dia", async () => {
    await setHearts(farmId, me, abigail, 3, db);
    await setHearts(farmId, me, abigail, 4, db);
    await setHearts(farmId, me, abigail, 20, db); // sem casamento: limita a 10
    const f = (await db.friendships.get([farmId, me, "abigail"]))!;
    expect(f.hearts).toBe(10);
    expect(f.heartsLog).toEqual([{ day: 0, hearts: 10 }]);
    expect(await db.friendships.get([farmId, other, "abigail"])).toBeUndefined();
  });
});

describe("casamento", () => {
  const lewis = villagers.find((v) => v.id === "lewis")!;

  it("cônjuge vai a 14 corações e recebe presente todo dia", async () => {
    expect(await setSpouse(farmId, me, abigail, db)).toEqual({ ok: true });
    await setHearts(farmId, me, abigail, 14, db);
    expect((await db.friendships.get([farmId, me, "abigail"]))!.hearts).toBe(14);
    await setDate(farmId, { season: "spring", day: 2 }, db);
    for (const day of [2, 3, 4, 5]) {
      await setDate(farmId, { day }, db);
      expect(await giveGiftTo(farmId, me, abigail, "(O)276", db)).toEqual({ ok: true });
    }
    // para o outro jogador, Abigail não é cônjuge: vale o limite da semana
    for (const day of [2, 3]) {
      await setDate(farmId, { day }, db);
      await giveGiftTo(farmId, other, abigail, "(O)276", db);
    }
    await setDate(farmId, { day: 4 }, db);
    expect(await giveGiftTo(farmId, other, abigail, "(O)276", db)).toEqual({ ok: false, reason: "week" });
  });

  it("cada aldeão casa com um jogador só; aldeão não casável recusa; desfazer volta a 10 corações", async () => {
    await setSpouse(farmId, me, abigail, db);
    expect(await setSpouse(farmId, other, abigail, db)).toEqual({ ok: false, reason: "taken", byPlayerId: me });
    expect(await setSpouse(farmId, other, lewis, db)).toEqual({ ok: false, reason: "notMarriageable" });
    // Krobus não é casável, mas pode ser colega de quarto (wiki, Krobus)
    const krobus = villagers.find((v) => v.id === "krobus")!;
    expect(await setSpouse(farmId, other, krobus, db)).toEqual({ ok: true });
    await setHearts(farmId, other, krobus, 14, db);
    expect((await db.friendships.get([farmId, other, "krobus"]))!.hearts).toBe(14);
    await setHearts(farmId, me, abigail, 13, db);
    await setSpouse(farmId, me, null, db);
    expect((await db.players.get(me))!.spouseId).toBeNull();
    expect((await db.friendships.get([farmId, me, "abigail"]))!.hearts).toBe(10);
  });

  it("vai no backup", async () => {
    await setSpouse(farmId, me, abigail, db);
    const parsed = parseBackup(JSON.stringify(await exportBackup(db)));
    expect(parsed.ok && parsed.backup.data.players.find((p) => p.id === me)?.spouseId).toBe("abigail");
  });
});

describe("pacotes da fazenda", () => {
  it("o toque que preenche a última vaga avisa que concluiu", async () => {
    const b = bundle("spring-foraging");
    for (const i of [0, 1, 2]) expect((await toggleBundleItem(farmId, b, i, db)).completedNow).toBe(false);
    expect((await toggleBundleItem(farmId, b, 3, db)).completedNow).toBe(true);
    expect((await db.bundleProgress.get([farmId, b.id]))!.delivered).toEqual([0, 1, 2, 3]);
  });

  it("é da fazenda: trocar o jogador ativo não muda o pacote", async () => {
    const b = bundle("crab-pot");
    await completeBundle(farmId, b, db);
    await setActivePlayer(other, db);
    expect((await db.bundleProgress.get([farmId, b.id]))!.delivered).toHaveLength(5);
  });
});

describe("peixes pescados (por jogador)", () => {
  it("marca para o jogador ativo; tocar de novo desmarca; o outro jogador não vê", async () => {
    expect(await toggleCollected(farmId, me, "fish", "(O)128", db)).toBe(true);
    expect(await db.collections.get([farmId, me, "fish", "(O)128"])).toBeTruthy();
    expect(await db.collections.get([farmId, other, "fish", "(O)128"])).toBeUndefined();
    expect(await toggleCollected(farmId, me, "fish", "(O)128", db)).toBe(false);
    expect(await db.collections.count()).toBe(0);
  });

  it("vai no backup e some quando o jogador é removido", async () => {
    await toggleCollected(farmId, other, "fish", "(O)128", db);
    expect((await exportBackup(db)).data.collections).toHaveLength(1);
    await removePlayer(other, db);
    expect(await db.collections.count()).toBe(0);
  });
});

describe("contadores da Perfeição", () => {
  it("os da fazenda não têm dono; os de jogador vão para o ativo; 0 apaga", async () => {
    await setStat(farmId, me, "farmStat", "walnuts", 12, db);
    expect(await db.collections.get([farmId, 0, "farmStat", "walnuts"])).toMatchObject({ quantity: 12 });
    await setStat(farmId, me, "playerStat", "skill:farming", 7, db);
    expect(await db.collections.get([farmId, me, "playerStat", "skill:farming"])).toMatchObject({ quantity: 7 });
    expect(await db.collections.get([farmId, other, "playerStat", "skill:farming"])).toBeUndefined();
    await setStat(farmId, me, "playerStat", "skill:farming", 0, db);
    expect(await db.collections.get([farmId, me, "playerStat", "skill:farming"])).toBeUndefined();
  });

  it("museu é da fazenda: marcado por um jogador vale para todos", async () => {
    await toggleCollected(farmId, other, "museum", "(O)96", db);
    expect(await db.collections.get([farmId, 0, "museum", "(O)96"])).toBeTruthy();
  });
});

describe("notas e exclusões", () => {
  it("notas do dia com responsável; remover o jogador deixa a nota sem responsável e apaga as amizades dele", async () => {
    const id = (await addNote(farmId, 12, "comprar 5 sementes de morango", other, db))!;
    expect(await addNote(farmId, 12, "   ", null, db)).toBeNull();
    await toggleNote(id, db);
    await setHearts(farmId, other, abigail, 2, db);
    await removePlayer(other, db);
    expect(await db.notes.get(id)).toMatchObject({ done: true, playerId: null, day: 12 });
    expect(await db.friendships.where("playerId").equals(other).count()).toBe(0);
  });

  it("apagar a fazenda apaga todo o progresso dela", async () => {
    await addNote(farmId, 0, "x", null, db);
    await completeBundle(farmId, bundle("construction"), db);
    await setHearts(farmId, me, abigail, 2, db);
    await deleteFarm(farmId, db);
    expect(await db.notes.count()).toBe(0);
    expect(await db.bundleProgress.count()).toBe(0);
    expect(await db.friendships.count()).toBe(0);
  });
});

describe("backup", () => {
  it("salvar e restaurar devolve o mesmo progresso", async () => {
    await setDate(farmId, { season: "summer", day: 9, year: 2 }, db);
    await completeBundle(farmId, bundle("crab-pot"), db);
    await giveGiftTo(farmId, me, abigail, "(O)276", db);
    await addNote(farmId, toIndex({ year: 2, season: "summer", day: 9 }), "pescar", me, db);
    const backup = await exportBackup(db);

    const other = new CompanionDB(`restore-${n++}`);
    await ensureSetup(other);
    const parsed = parseBackup(JSON.stringify(backup));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    await restoreBackup(parsed.backup, other);
    const again = await exportBackup(other);
    expect(again.data).toEqual(backup.data);
  });

  it("recusa arquivos que não são backup, inválidos ou de versão mais nova", async () => {
    expect(parseBackup("{oops").ok).toBe(false);
    expect(parseBackup(JSON.stringify({ app: "outro" })).ok).toBe(false);
    const backup = await exportBackup(db);
    expect(parseBackup(JSON.stringify({ ...backup, schemaVersion: 99 })).ok).toBe(false);
    const broken = structuredClone(backup);
    broken.data.players[0].farmId = 999;
    expect(parseBackup(JSON.stringify(broken))).toMatchObject({ ok: false });
    const bad = structuredClone(backup) as any;
    bad.data.farms[0].date.day = 40;
    expect(parseBackup(JSON.stringify(bad)).ok).toBe(false);
  });

  it("aceita backup da versão 1 (sem as tabelas da Fase 2)", async () => {
    const backup = await exportBackup(db);
    const v1 = { ...backup, schemaVersion: 1, data: { farms: backup.data.farms, players: backup.data.players, settings: backup.data.settings } };
    const parsed = parseBackup(JSON.stringify(v1));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.backup.data.notes).toEqual([]);
  });
});

describe("migração do esquema", () => {
  it("abrir a versão atual sobre um banco da versão 1 mantém o progresso", async () => {
    const name = `migration-${n++}`;
    const v1 = new Dexie(name);
    v1.version(1).stores({ farms: "++id", players: "++id, farmId", settings: "key" });
    await v1.table("farms").add({
      name: "Antiga",
      date: { year: 3, season: "fall", day: 20 },
      forecasts: {},
      unlockedAreas: ["mines"],
      createdAt: 1,
    });
    await v1.table("settings").put({ key: "app", language: "pt-BR", spoilerFree: false, activeFarmId: 1, activePlayerId: null });
    v1.close();

    const v2 = new CompanionDB(name);
    await v2.open();
    expect(v2.verno).toBe(SCHEMA_VERSION);
    expect((await v2.farms.get(1))!).toMatchObject({ name: "Antiga", date: { year: 3, season: "fall", day: 20 } });
    expect((await v2.settings.get("app"))!.spoilerFree).toBe(false);
    expect(await v2.notes.count()).toBe(0);
    expect(await v2.collections.count()).toBe(0);
  });
});

describe("hora do jogo", () => {
  it("marca a hora e zera ao mudar de dia; recusa hora inválida", async () => {
    const { setGameTime, shiftDay } = await import("../src/db/actions.ts");
    await setGameTime(farmId, 1400, db);
    expect((await db.farms.get(farmId))!.time).toBe(1400);
    await shiftDay(farmId, 1, db);
    expect((await db.farms.get(farmId))!.time).toBeNull();
    await expect(setGameTime(farmId, 500, db)).rejects.toThrow();
  });
});

describe("nomes corrigidos", () => {
  it("grava, apaga com vazio, vai no backup e muda o nome mostrado", async () => {
    const { setNameFix } = await import("../src/db/actions.ts");
    const { displayName, setNameFixes, overridesSnippet } = await import("../src/lib/names.ts");
    await setNameFix("(O)344", "  Geleia  ", db);
    expect((await db.nameFixes.get("(O)344"))!.namePt).toBe("Geleia");
    expect(parseBackup(JSON.stringify(await exportBackup(db))).ok).toBe(true);
    expect((await exportBackup(db)).data.nameFixes).toEqual([{ key: "(O)344", namePt: "Geleia" }]);
    setNameFixes(new Map([["(O)344", "Geleia"]]));
    expect(displayName({ id: "(O)344", namePt: null, nameEn: "Jelly" })).toBe("Geleia");
    expect(displayName({ id: "(O)1", namePt: null, nameEn: "X" })).toBe("X");
    expect(JSON.parse(overridesSnippet(new Map([["(O)344", "Geleia"]])))).toEqual({ itemNamesPt: { "(O)344": "Geleia" } });
    setNameFixes(new Map());
    await setNameFix("(O)344", "", db);
    expect(await db.nameFixes.get("(O)344")).toBeUndefined();
  });
});

describe("plantios", () => {
  it("são da fazenda, vão no backup, colher mantém quem rebrota e apagar a fazenda apaga", async () => {
    const { addPlanting, harvestPlanting } = await import("../src/db/actions.ts");
    const a = await addPlanting(farmId, { cropId: "strawberry", tiles: 12, plantedDay: 0, fertilizer: "none", agriculturist: false, greenhouse: false }, db);
    const b = await addPlanting(farmId, { cropId: "parsnip", tiles: 0, plantedDay: 0, fertilizer: "none", agriculturist: false, greenhouse: true }, db);
    expect((await db.plantings.get(b))!.tiles).toBe(1);
    await harvestPlanting(a, 8, true, db);
    await harvestPlanting(b, 4, false, db);
    const { deletePlantings } = await import("../src/db/actions.ts");
    const c = await addPlanting(farmId, { cropId: "parsnip", tiles: 1, plantedDay: 0, fertilizer: "none", agriculturist: false, greenhouse: false }, db);
    const d2 = await addPlanting(farmId, { cropId: "parsnip", tiles: 1, plantedDay: 1, fertilizer: "none", agriculturist: false, greenhouse: false }, db);
    await deletePlantings([c, d2], db);
    expect(await db.plantings.bulkGet([c, d2])).toEqual([undefined, undefined]);
    expect((await db.plantings.get(a))!.lastHarvestDay).toBe(8);
    expect(await db.plantings.get(b)).toBeUndefined();
    const backup = await exportBackup(db);
    expect(backup.data.plantings).toHaveLength(1);
    expect(parseBackup(JSON.stringify(backup)).ok).toBe(true);
    await deleteFarm(farmId, db);
    expect(await db.plantings.count()).toBe(0);
  });

  it("abrir a versão atual sobre um banco da versão 4 mantém o progresso", async () => {
    const name = `v4-${n++}`;
    const v4 = new Dexie(name);
    v4.version(4).stores({
      farms: "++id",
      players: "++id, farmId",
      settings: "key",
      bundleProgress: "[farmId+bundleId], farmId",
      friendships: "[farmId+playerId+villagerId], farmId, playerId, [farmId+playerId]",
      notes: "++id, farmId, [farmId+day], playerId",
      collections: "[farmId+playerId+kind+itemId], farmId, playerId, [farmId+playerId]",
      nameFixes: "key",
    });
    await v4.table("notes").add({ farmId: 1, day: 3, text: "guardar", playerId: null, done: false, createdAt: 1 });
    v4.close();
    const v5 = new CompanionDB(name);
    await v5.open();
    expect(v5.verno).toBe(SCHEMA_VERSION);
    expect(await v5.layoutAreas.count()).toBe(0);
    expect((await v5.notes.toArray())[0].text).toBe("guardar");
    expect(await v5.plantings.count()).toBe(0);
  });
});

describe("áreas do guia", () => {
  it("são da fazenda, vão no backup e saem com a fazenda; nome vazio vira o tamanho", async () => {
    const { saveLayoutArea } = await import("../src/db/actions.ts");
    const id = await saveLayoutArea(
      farmId,
      { name: "  ", width: 15, height: 9, border: false, sprinklerId: "iridium", nozzle: false, scarecrowId: null, sprinklers: 6, plants: 129, scarecrows: 0 },
      db,
    );
    expect((await db.layoutAreas.get(id))!.name).toBe("15×9");
    const backup = await exportBackup(db);
    expect(backup.data.layoutAreas).toHaveLength(1);
    expect(parseBackup(JSON.stringify(backup)).ok).toBe(true);
    await deleteFarm(farmId, db);
    expect(await db.layoutAreas.count()).toBe(0);
  });
});
