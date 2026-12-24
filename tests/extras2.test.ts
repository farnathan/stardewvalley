import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { areasData } from "../src/data/areas.ts";
import { bundles, fishByItemId, items, itemsById, villagers } from "../src/data/index.ts";
import { layouts } from "../src/data/layouts.ts";
import { luckData } from "../src/data/luck.ts";
import { ensureSetup, setDate, setTodayLuck } from "../src/db/actions.ts";
import { exportBackup, parseBackup } from "../src/db/backup.ts";
import { CompanionDB } from "../src/db/db.ts";
import { buffFoods, healingFoods, minesFloor, minesWeapons, strongestWeapons, weaponAreas } from "../src/lib/areas.ts";
import { toIndex } from "../src/lib/calendar.ts";
import { scopeOf } from "../src/lib/coop.ts";
import { daysUntilGiftReset, giftsPending } from "../src/lib/gifts.ts";
import { LUCK_CHOICES, luckTips, luckToday } from "../src/lib/luck.ts";
import { buildGreenhouseGrid, greenhouseTrees, optimize, sprinklersBlockingTrees } from "../src/lib/sprinklers.ts";
import { leavesWithSeason } from "../src/lib/today.ts";

describe("sorte do dia", () => {
  it("dados da wiki: 6 mensagens em português, efeitos e comidas com ID", () => {
    expect(luckData.levels.map((l) => l.id)).toEqual(["veryGood", "good", "neutral", "absoluteNeutral", "bad", "veryBad"]);
    for (const l of luckData.levels) expect(l.messagePt).toBeTruthy();
    for (const id of luckData.foods) expect(itemsById.has(id)).toBe(true);
  });

  it("é de cada jogador (coop.ts) e só vale no dia em que foi marcada", () => {
    expect(scopeOf("luck")).toBe("player");
    expect(luckToday({ day: 10, level: "good" }, 10)).toBe("good");
    expect(luckToday({ day: 10, level: "good" }, 11)).toBeNull();
    expect(luckToday(null, 11)).toBeNull();
  });

  it("dicas sem as áreas fechadas", () => {
    for (const c of LUCK_CHOICES) expect(luckTips(c, () => true).length).toBeGreaterThan(0);
    const closed = luckTips("veryGood", () => false);
    expect(closed.some((t) => t.area)).toBe(false);
    expect(luckTips("veryGood", () => true).some((t) => t.area === "skullCavern")).toBe(true);
  });

  let db: CompanionDB;
  let n = 0;
  beforeEach(async () => {
    db = new CompanionDB(`luck-${n++}`);
    await ensureSetup(db);
  });

  it("marca para o jogador ativo, apaga com o mesmo toque e entra no backup", async () => {
    const s = (await db.settings.get("app"))!;
    const [me, other] = (await db.players.where("farmId").equals(s.activeFarmId!).sortBy("order")).map((p) => p.id);
    await setDate(s.activeFarmId!, { season: "summer", day: 3 }, db);
    await setTodayLuck(s.activeFarmId!, me, "bad", db);
    expect((await db.players.get(me))!.luck).toEqual({ day: toIndex({ year: 1, season: "summer", day: 3 }), level: "bad" });
    expect((await db.players.get(other))!.luck).toBeUndefined();
    expect(parseBackup(JSON.stringify(await exportBackup(db))).ok).toBe(true);
    await setTodayLuck(s.activeFarmId!, me, null, db);
    expect((await db.players.get(me))!.luck).toBeNull();
  });
});

describe("presentes da semana", () => {
  const d = (day: number) => ({ year: 1, season: "spring" as const, day });
  it("dias até o domingo", () => {
    expect(daysUntilGiftReset(d(1))).toBe(6); // segunda
    expect(daysUntilGiftReset(d(6))).toBe(1); // sábado
    expect(daysUntilGiftReset(d(7))).toBe(7); // domingo: começou agora
  });

  it("quem ainda pode ganhar: com amizade marcada, abaixo do máximo e com vaga na semana", () => {
    const [a, b, c, e, f] = villagers;
    const day = toIndex(d(3));
    const fr = new Map([
      [a.id, { hearts: 2, gifts: [] }],
      [b.id, { hearts: 6, gifts: [] }],
      [c.id, { hearts: 5, gifts: [{ day: toIndex(d(2)), itemId: "x" }] }],
      [e.id, { hearts: 10, gifts: [] }], // no máximo
      [f.id, { hearts: 3, gifts: [{ day, itemId: "x" }] }], // já ganhou hoje
    ]);
    const list = giftsPending(villagers, fr, d(3));
    // quem ganhou hoje fica no fim
    expect(list.map((p) => p.villager.id)).toEqual([b.id, a.id, c.id, f.id]);
    expect(list[3].today).toBe(true);
    expect(list[2].given).toBe(1);
    // cônjuge passa dos 10 corações
    expect(giftsPending(villagers, fr, d(3), e.id).some((p) => p.villager.id === e.id)).toBe(true);
  });
});

describe("itens que saem com a estação", () => {
  it("peixe de uma estação só sai; o de várias estações seguidas, não", () => {
    const one = [...fishByItemId.values()].find((f) => f.seasons.length === 1 && f.seasons[0] === "spring")!;
    expect(leavesWithSeason(itemsById.get(one.itemId)!, one, "spring", "summer")).toBe(true);
    const many = [...fishByItemId.values()].find((f) => f.seasons.includes("spring") && f.seasons.includes("summer"))!;
    expect(leavesWithSeason(itemsById.get(many.itemId)!, many, "spring", "summer")).toBe(false);
  });

  it("há itens dos pacotes que saem com a primavera", () => {
    const pending = new Set(bundles.bundles.flatMap((b) => b.items.map((i) => i.itemId)));
    const leaving = items.filter((i) => pending.has(i.id) && leavesWithSeason(i, fishByItemId.get(i.id), "spring", "summer"));
    expect(leaving.length).toBeGreaterThan(3);
  });
});

describe("árvores frutíferas na estufa", () => {
  const gh = layouts.greenhouse;
  const trees = greenhouseTrees(gh, gh.trees);
  it("cabem as 18 da galeria da wiki, com 2 tiles entre elas, fora da borda e dos cantos", () => {
    expect(trees).toHaveLength(gh.trees.reference!);
    for (const t of trees) {
      const outside = t.x < -1 || t.y < -1 || t.x > gh.width || t.y > gh.height;
      expect(outside).toBe(true);
      // canto: o tile encostado nas duas paredes
      const r = gh.trees.region;
      const wallX = t.x === -1 - r || t.x === gh.width + r;
      const wallY = t.y === -1 - r || t.y === gh.height + r;
      expect(wallX && wallY).toBe(false);
      for (const u of trees) if (u !== t) expect(Math.max(Math.abs(t.x - u.x), Math.abs(t.y - u.y))).toBeGreaterThan(gh.trees.gap);
    }
  });

  it("aspersor na borda de cima fica perto das árvores de cima; nas laterais, não", () => {
    expect(sprinklersBlockingTrees([{ x: 5, y: -1 }], trees, 1)).toHaveLength(1);
    expect(sprinklersBlockingTrees([{ x: -1, y: 4 }], trees, 1)).toHaveLength(0);
  });

  it("mapa da estufa inteira tem a faixa das árvores em volta", () => {
    const shape = layouts.sprinklers.find((s) => s.id === "iridium")!.shape;
    const area = { width: gh.width, height: gh.height, border: true };
    const grid = buildGreenhouseGrid(shape, area, optimize(shape, area, 0.1), trees, gh.trees);
    expect(grid).toHaveLength(gh.height + 2 + 2 * gh.trees.region);
    expect(grid.flat().filter((c) => c === "tree")).toHaveLength(18);
  });
});

describe("guia das áreas", () => {
  const w = areasData.weapons;
  it("todas as áreas com nome e texto em português; sementes do Oásis com ID", () => {
    for (const a of areasData.areas) expect(a.namePt && a.introPt).toBeTruthy();
    for (const o of areasData.oasis) expect(itemsById.has(o.itemId)).toBe(true);
  });

  it("armas por faixa de andar das Minas só ficam mais fortes", () => {
    const bands = minesWeapons(w);
    expect(bands).toHaveLength(3);
    for (const b of bands) for (const x of b.weapons) expect(minesFloor(x)!).toBeLessThanOrEqual(b.band[1]);
    const best = bands.map((b) => b.weapons[0].damage[1]);
    expect(best[2]).toBeGreaterThanOrEqual(best[0]);
  });

  it("áreas de onde cada arma sai (modo sem spoilers)", () => {
    const galaxyDagger = w.find((x) => x.afterGalaxy)!;
    expect(weaponAreas(galaxyDagger)).toEqual(["desert"]);
    const volcano = w.find((x) => x.volcano)!;
    expect(weaponAreas(volcano)).toEqual(["island"]);
    expect(strongestWeapons(w, 3, true).every((x) => x.volcano)).toBe(true);
  });

  it("comidas: as que mais curam e as de cada bônus", () => {
    const heal = healingFoods(areasData.foods, 3);
    expect(heal[0].health).toBeGreaterThanOrEqual(heal[2].health);
    const [speed] = buffFoods(areasData.foods, ["Speed"]);
    expect(speed.foods.length).toBeGreaterThan(0);
    expect(speed.foods.every((f) => f.food.buffs.some((b) => b.stat === "Speed"))).toBe(true);
  });
});
