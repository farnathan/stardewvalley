import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { areasData } from "../src/data/areas.ts";
import { artisanData } from "../src/data/artisan.ts";
import { fruitTreesData } from "../src/data/fruitTrees.ts";
import { itemsById } from "../src/data/index.ts";
import { addFruitTree, deleteFruitTree, ensureSetup, setDate } from "../src/db/actions.ts";
import { exportBackup, parseBackup, restoreBackup } from "../src/db/backup.ts";
import { CompanionDB } from "../src/db/db.ts";
import { nextReward, weaponReady } from "../src/lib/areas.ts";
import { artisanChoice, withArtisan } from "../src/lib/artisan.ts";
import { toIndex } from "../src/lib/calendar.ts";
import { scopeOf } from "../src/lib/coop.ts";
import { daysToGrow, treeStatus } from "../src/lib/fruitTrees.ts";

describe("profissão Artesão", () => {
  const a = artisanData;
  it("+40% no artesanato, menos óleo e café (wiki)", () => {
    expect(a.artisanPercent).toBe(40);
    expect(withArtisan(a, 100, null, true)).toBe(140);
    expect(withArtisan(a, 100, a.artisanExcept[0], true)).toBe(100);
    expect(withArtisan(a, 100, null, false)).toBe(100);
  });
  it("vinho de fruta de 100g: 300g sem e 420g com o Artesão", () => {
    const fruit = a.fruits[0];
    expect(artisanChoice(a, fruit, 100)!.keg.price).toBe(300);
    expect(artisanChoice(a, fruit, 100, true)!.keg.price).toBe(420);
  });
});

describe("árvores frutíferas", () => {
  it("28 dias; mudas de qualidade crescem 2×, 3× e 5× mais rápido", () => {
    expect(daysToGrow(fruitTreesData, 0)).toBe(28);
    expect(daysToGrow(fruitTreesData, 1)).toBe(14);
    expect(daysToGrow(fruitTreesData, 2)).toBe(10);
    expect(daysToGrow(fruitTreesData, 4)).toBe(6);
  });
  it("dá fruta na estação dela; na estufa, o ano todo", () => {
    const tree = fruitTreesData.trees.find((t) => t.season === "spring")!;
    const planted = toIndex({ year: 1, season: "spring", day: 1 });
    const p = { plantedDay: planted, quality: 0 as const, greenhouse: false };
    expect(treeStatus(fruitTreesData, tree, p, planted + 27)).toEqual({ kind: "growing", daysLeft: 1, readyDay: planted + 28 });
    // dia 29 = Verão 1: cresceu, mas a fruta é da primavera
    expect(treeStatus(fruitTreesData, tree, p, planted + 28)).toEqual({ kind: "waiting", season: "spring" });
    expect(treeStatus(fruitTreesData, tree, { ...p, greenhouse: true }, planted + 28)).toEqual({ kind: "fruiting" });
  });
  it("Banana e Manga vêm da ilha (modo sem spoilers); todas com muda e fruta com nome", () => {
    expect(fruitTreesData.trees.filter((t) => t.area === "island")).toHaveLength(2);
    for (const t of fruitTreesData.trees) {
      expect(itemsById.get(t.saplingItemId)?.namePt).toBeTruthy();
      expect(itemsById.get(t.fruitItemId)?.namePt).toBeTruthy();
    }
  });

  let db: CompanionDB;
  let n = 0;
  beforeEach(async () => {
    db = new CompanionDB(`trees-${n++}`);
    await ensureSetup(db);
  });
  it("registro é da fazenda, no dia de hoje, e entra no backup", async () => {
    expect(scopeOf("fruitTrees")).toBe("farm");
    const farmId = (await db.settings.get("app"))!.activeFarmId!;
    await setDate(farmId, { season: "summer", day: 5 }, db);
    const id = await addFruitTree(farmId, { treeId: fruitTreesData.trees[0].id, quality: 2, count: 3, greenhouse: true }, db);
    expect((await db.fruitTrees.get(id))!.plantedDay).toBe(toIndex({ year: 1, season: "summer", day: 5 }));
    const parsed = parseBackup(JSON.stringify(await exportBackup(db)));
    expect(parsed.ok).toBe(true);
    await deleteFruitTree(id, db);
    expect(await db.fruitTrees.count()).toBe(0);
    if (parsed.ok) await restoreBackup(parsed.backup, db);
    expect(await db.fruitTrees.count()).toBe(1);
  });
});

describe("andar das Minas", () => {
  it("elevador de 5 em 5 e o próximo baú depois do andar alcançado", () => {
    expect(areasData.elevatorStep).toBe(5);
    expect(nextReward(areasData.minesRewards, 0)!.floor).toBe(10);
    expect(nextReward(areasData.minesRewards, 15)!.floor).toBe(20);
    expect(nextReward(areasData.minesRewards, 120)).toBeNull();
  });
  it("armas que já dá para pegar com o andar alcançado", () => {
    const steel = areasData.weapons.find((w) => w.minesChest === 20)!;
    expect(weaponReady(steel, 15)).toBe(false);
    expect(weaponReady(steel, 20)).toBe(true);
    const volcano = areasData.weapons.find((w) => w.volcano && !w.guild)!;
    expect(weaponReady(volcano, 120)).toBe(false);
  });
});
