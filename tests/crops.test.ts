import { describe, expect, it } from "vitest";
import { crops, fertilizers } from "../src/data/index.ts";
import {
  canStillPlant,
  growthDays,
  harvestDates,
  lastPlantingDate,
  profitFrom,
  profitPerDay,
  seasonEnd,
} from "../src/lib/crops.ts";
import type { GameDate } from "../src/lib/calendar.ts";

const crop = (id: string) => crops.find((c) => c.id === id)!;
const d = (season: GameDate["season"], day: number, year = 1): GameDate => ({ year, season, day });

describe("dados de cultivos", () => {
  it("todos têm estação, semente e os 7 tempos de crescimento", () => {
    expect(crops.length).toBeGreaterThanOrEqual(35);
    for (const c of crops) {
      expect(c.seasons.length, c.id).toBeGreaterThan(0);
      for (const k of ["0", "10", "20", "25", "33", "35", "43"] as const) expect(c.growthDays[k], `${c.id} ${k}`).toBeGreaterThan(0);
      expect(c.growthDays["43"], c.id).toBeLessThanOrEqual(c.growthDays["0"]);
    }
    expect(fertilizers.map((f) => f.speed)).toEqual([10, 25, 33]);
  });
});

describe("dias até colher", () => {
  it("usa os tempos da wiki para fertilizante e Agricultor", () => {
    const parsnip = crop("parsnip");
    expect(growthDays(parsnip)).toBe(4);
    expect(growthDays(parsnip, { fertilizer: "speedGro", agriculturist: false })).toBe(parsnip.growthDays["10"]);
    expect(growthDays(parsnip, { fertilizer: "none", agriculturist: true })).toBe(parsnip.growthDays["10"]);
    expect(growthDays(parsnip, { fertilizer: "hyper", agriculturist: true })).toBe(parsnip.growthDays["43"]);
    expect(growthDays(crop("cauliflower"), { fertilizer: "deluxe", agriculturist: true })).toBe(crop("cauliflower").growthDays["35"]);
  });
});

describe("ainda dá tempo de plantar até o dia 28?", () => {
  it("Chirívia (4 dias): plantando no dia 24 colhe no 28; no 25 já não dá", () => {
    expect(harvestDates(crop("parsnip"), d("spring", 24))).toEqual([d("spring", 28)]);
    expect(canStillPlant(crop("parsnip"), d("spring", 25))).toBe(false);
    expect(lastPlantingDate(crop("parsnip"), d("spring", 10))).toEqual(d("spring", 24));
  });

  it("com fertilizante o prazo estica", () => {
    const parsnip = crop("parsnip");
    const fast = { fertilizer: "hyper" as const, agriculturist: true };
    expect(lastPlantingDate(parsnip, d("spring", 1), fast)).toEqual(d("spring", 28 - parsnip.growthDays["43"]));
    expect(canStillPlant(parsnip, d("spring", 25), fast)).toBe(parsnip.growthDays["43"] <= 3);
  });

  it("Morango: plantando até Primavera 16 colhe duas vezes (wiki, Festivals)", () => {
    expect(harvestDates(crop("strawberry"), d("spring", 16))).toHaveLength(2);
    expect(harvestDates(crop("strawberry"), d("spring", 17))).toHaveLength(1);
  });

  it("Milho plantado no Verão segue até Outono 28", () => {
    const corn = crop("corn");
    expect(seasonEnd(corn, d("summer", 1))).toEqual(d("fall", 28));
    expect(seasonEnd(corn, d("fall", 3))).toEqual(d("fall", 28));
    const h = harvestDates(corn, d("summer", 1));
    expect(h[0]).toEqual(d("summer", 15));
    expect(h.at(-1)).toEqual(d("fall", 27));
    expect(lastPlantingDate(corn, d("summer", 5))).toEqual(d("fall", 14));
  });

  it("fora da estação não planta; cultivo de ano todo não tem prazo", () => {
    expect(canStillPlant(crop("parsnip"), d("summer", 1))).toBe(false);
    expect(lastPlantingDate(crop("parsnip"), d("summer", 1))).toBeNull();
    expect(seasonEnd(crop("cactus-fruit"), d("winter", 10))).toBeNull();
  });

  it("na virada do ano o Inverno 28 é o limite do Pó-de-melão", () => {
    expect(seasonEnd(crop("powdermelon"), d("winter", 3, 2))).toEqual(d("winter", 28, 2));
  });
});

describe("lucro", () => {
  it("cultivo sem rebrota replanta; com rebrota paga a semente uma vez", () => {
    const parsnip = crop("parsnip");
    const r = profitFrom(parsnip, d("spring", 1))!;
    expect(r.harvests).toBe(Math.floor(27 / 4));
    expect(r.profit).toBe(r.harvests * (parsnip.sellPrice! - parsnip.seedPrice!));
    const blueberry = crop("blueberry");
    const b = profitFrom(blueberry, d("summer", 1))!;
    expect(b.profit).toBe(b.harvests * blueberry.harvestYield * blueberry.sellPrice! - blueberry.seedPrice!);
    expect(profitPerDay(blueberry)).toBeGreaterThan(profitPerDay(parsnip)!);
  });
});

describe("plano de plantio", () => {
  it("soma canteiros, sementes e lucro; conta o que não dá tempo", async () => {
    const { planSummary } = await import("../src/lib/crops.ts");
    const parsnip = crop("parsnip");
    const plant = d("spring", 1);
    const one = profitFrom(parsnip, plant)!;
    const s = planSummary([{ crop: parsnip, tiles: 10 }], plant);
    expect(s.tiles).toBe(10);
    expect(s.profit).toBe(10 * one.profit);
    expect(s.seedCost).toBe(10 * parsnip.seedPrice! * one.harvests); // replanta a cada colheita
    const late = planSummary([{ crop: parsnip, tiles: 5 }], d("spring", 26));
    expect(late.tooLate).toBe(5);
    expect(late.profit).toBe(0);
    const blueberry = crop("blueberry");
    expect(planSummary([{ crop: blueberry, tiles: 2 }], d("summer", 1)).seedCost).toBe(2 * blueberry.seedPrice!);
  });
});
