import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  addPlayer,
  createFarm,
  deleteFarm,
  ensureSetup,
  removePlayer,
  setDate,
  setMe,
  setTomorrowForecast,
  shiftDay,
  toggleArea,
} from "../src/db/actions.ts";
import { CompanionDB } from "../src/db/db.ts";
import { weatherOn } from "../src/lib/calendar.ts";
import { MAX_PLAYERS } from "../src/lib/coop.ts";

let db: CompanionDB;
let n = 0;
beforeEach(async () => {
  db = new CompanionDB(`test-${n++}`);
  await ensureSetup(db);
});
const activeFarm = async () => db.farms.get((await db.settings.get("app"))!.activeFarmId!);

describe("primeira abertura", () => {
  it("cria uma fazenda em Primavera 1 com dois jogadores, modo sem spoilers ligado", async () => {
    const farm = (await activeFarm())!;
    expect(farm.date).toEqual({ year: 1, season: "spring", day: 1 });
    const players = await db.players.where("farmId").equals(farm.id).toArray();
    expect(players.map((p) => [p.name, p.isMe])).toEqual([
      ["Você", true],
      ["Jogador 2", false],
    ]);
    const s = await db.settings.get("app");
    expect(s?.spoilerFree).toBe(true);
    expect(s?.activePlayerId).toBe(players[0].id);
  });

  it("rodar de novo (ou duas vezes ao mesmo tempo) não duplica", async () => {
    await Promise.all([ensureSetup(db), ensureSetup(db)]);
    expect(await db.farms.count()).toBe(1);
    expect(await db.players.count()).toBe(2);
  });
});

describe("data e clima (critério de aceite)", () => {
  it("+1 em Inverno 28 vai para Primavera 1 do ano seguinte; o clima registrado vale só para o dia seguinte", async () => {
    const farm = (await activeFarm())!;
    await setDate(farm.id, { year: 1, season: "winter", day: 28 }, db);
    await setTomorrowForecast(farm.id, "snow", db);
    await shiftDay(farm.id, 1, db);
    let f = (await activeFarm())!;
    expect(f.date).toEqual({ year: 2, season: "spring", day: 1 });
    expect(weatherOn(f.forecasts, f.date)).toBe("snow"); // a previsão virou o clima de hoje
    expect(weatherOn(f.forecasts, { year: 2, season: "spring", day: 2 })).toBeNull();
    await shiftDay(farm.id, 1, db);
    f = (await activeFarm())!;
    expect(weatherOn(f.forecasts, f.date)).toBeNull();
  });

  it("−1 dia volta e toggleArea liga e desliga", async () => {
    const farm = (await activeFarm())!;
    await shiftDay(farm.id, 1, db);
    await shiftDay(farm.id, -1, db);
    expect((await activeFarm())!.date).toEqual({ year: 1, season: "spring", day: 1 });
    await toggleArea(farm.id, "mines", db);
    expect((await activeFarm())!.unlockedAreas).toEqual(["mines"]);
    await toggleArea(farm.id, "mines", db);
    expect((await activeFarm())!.unlockedAreas).toEqual([]);
  });

  it("rejeita data inválida", async () => {
    const farm = (await activeFarm())!;
    await expect(setDate(farm.id, { year: 1, season: "spring", day: 29 }, db)).rejects.toThrow();
  });
});

describe("jogadores", () => {
  it(`no máximo ${MAX_PLAYERS} jogadores`, async () => {
    const farm = (await activeFarm())!;
    for (let i = 0; i < 10; i++) await addPlayer(farm.id, db);
    expect(await db.players.where("farmId").equals(farm.id).count()).toBe(MAX_PLAYERS);
  });

  it("só um jogador é 'você'; remover o ativo escolhe outro; nunca fica sem jogador", async () => {
    const farm = (await activeFarm())!;
    const [me, other] = await db.players.where("farmId").equals(farm.id).sortBy("order");
    await setMe(other.id, db);
    expect((await db.players.get(me.id))!.isMe).toBe(false);
    expect((await db.players.get(other.id))!.isMe).toBe(true);
    await removePlayer(me.id, db); // era o jogador ativo
    expect((await db.settings.get("app"))!.activePlayerId).toBe(other.id);
    await removePlayer(other.id, db); // último: não remove
    expect(await db.players.where("farmId").equals(farm.id).count()).toBe(1);
  });
});

describe("fazendas", () => {
  it("criar troca para a nova; apagar volta para outra e apaga os jogadores dela", async () => {
    const first = (await activeFarm())!;
    const second = await createFarm("Segunda", db);
    expect((await db.settings.get("app"))!.activeFarmId).toBe(second);
    await deleteFarm(second, db);
    expect((await db.settings.get("app"))!.activeFarmId).toBe(first.id);
    expect(await db.players.where("farmId").equals(second).count()).toBe(0);
  });
});
