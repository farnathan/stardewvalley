import { describe, expect, it } from "vitest";
import { villagers } from "../src/data/index.ts";
import { collections, perfection } from "../src/data/extra.ts";
import { categoryResult, friendsAtMax, perfectionScore, type FarmProgress, type PlayerProgress } from "../src/lib/perfection.ts";

const cat = (id: string) => perfection.find((c) => c.id === id)!;
const player = (over: Partial<PlayerProgress> = {}): PlayerProgress => ({
  playerId: 1,
  shipped: 0,
  fish: 0,
  cooked: 0,
  crafted: 0,
  friends: 0,
  skillLevels: 0,
  stardrops: 0,
  monsterSlayer: false,
  ...over,
});
const noFarm: FarmProgress = { obelisks: 0, goldClock: false, walnuts: 0 };

describe("dados da Perfeição (wiki)", () => {
  it("11 categorias que somam 100%", () => {
    expect(perfection).toHaveLength(11);
    expect(perfection.reduce((a, c) => a + c.weight, 0)).toBe(100);
  });

  it("as listas de coleção têm o tamanho que a Perfeição pede", () => {
    expect(collections.shipped).toHaveLength(cat("shipped").total);
    expect(collections.fish).toHaveLength(cat("fish").total);
    expect(collections.cooking).toHaveLength(cat("cooking").total);
    expect(collections.crafting).toHaveLength(cat("crafting").total);
    expect(cat("friends").total).toBe(villagers.length);
    expect(collections.museum.artifacts.length + collections.museum.minerals.length).toBe(95);
  });

  it("sem itens repetidos em cada coleção", () => {
    for (const list of [collections.shipped, collections.fish, collections.cooking, collections.crafting, collections.museum.artifacts, collections.museum.minerals]) {
      expect(new Set(list.map((e) => e.key)).size).toBe(list.length);
    }
  });
});

describe("cálculo", () => {
  it("tudo completo dá 100%", () => {
    const full = player({ shipped: 154, fish: 72, cooked: 81, crafted: 149, friends: 34, skillLevels: 50, stardrops: 7, monsterSlayer: true });
    expect(perfectionScore(perfection, [full], { obelisks: 4, goldClock: true, walnuts: 130 }).total).toBeCloseTo(100);
  });

  it("crédito parcial proporcional; sem parcial só conta completo", () => {
    expect(categoryResult(cat("shipped"), [player({ shipped: 77 })], noFarm).credit).toBeCloseTo(0.5);
    expect(categoryResult(cat("stardrops"), [player({ stardrops: 6 })], noFarm).credit).toBe(0);
    expect(categoryResult(cat("stardrops"), [player({ stardrops: 7 })], noFarm).credit).toBe(1);
    expect(categoryResult(cat("monsterSlayer"), [player({ monsterSlayer: true })], noFarm).credit).toBe(1);
  });

  it("no co-op vale o melhor jogador, sem somar", () => {
    const a = player({ playerId: 1, fish: 40 });
    const b = player({ playerId: 2, fish: 30 });
    const r = categoryResult(cat("fish"), [a, b], noFarm);
    expect(r.value).toBe(40);
    expect(r.bestPlayerId).toBe(1);
    expect(r.ratio).toBeCloseTo(40 / 72);
  });

  it("Nível de Fazendeiro: soma dos níveis ÷ 2 (até 25)", () => {
    expect(categoryResult(cat("farmerLevel"), [player({ skillLevels: 25 })], noFarm).ratio).toBeCloseTo(12.5 / 25);
    expect(categoryResult(cat("farmerLevel"), [player({ skillLevels: 50 })], noFarm).credit).toBe(1);
  });

  it("obeliscos, relógio e nozes são da fazenda", () => {
    const r = perfectionScore(perfection, [player()], { obelisks: 2, goldClock: true, walnuts: 65 });
    expect(r.total).toBeCloseTo(cat("obelisks").weight / 2 + cat("goldClock").weight + cat("walnuts").weight / 2);
  });

  it("Grandes Amigos: 8 corações para casáveis, 10 para os outros", () => {
    const abigail = villagers.find((v) => v.id === "abigail")!; // casável
    const lewis = villagers.find((v) => v.id === "lewis")!;
    expect(friendsAtMax([abigail, lewis], new Map([["abigail", 8], ["lewis", 9]]))).toBe(1);
    expect(friendsAtMax([abigail, lewis], new Map([["abigail", 8], ["lewis", 10]]))).toBe(2);
  });
});
