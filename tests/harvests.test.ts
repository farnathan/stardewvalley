import { describe, expect, it } from "vitest";
import { bundles, crops, festivals, fishByItemId, items } from "../src/data/index.ts";
import { craftingRecipes } from "../src/data/extra.ts";
import { pendingEntries } from "../src/lib/bundles.ts";
import { toIndex, type GameDate } from "../src/lib/calendar.ts";
import { plantingStatus, sortByHarvest, type PlantingLike } from "../src/lib/plantings.ts";
import { requiredLevel, unlockedAtLevel } from "../src/lib/skills.ts";
import { availability } from "../src/lib/today.ts";

const crop = (id: string) => crops.find((c) => c.id === id)!;
const d = (season: GameDate["season"], day: number, year = 1): GameDate => ({ year, season, day });
const plant = (cropId: string, on: GameDate, extra: Partial<PlantingLike> = {}): PlantingLike => ({
  cropId,
  tiles: 1,
  plantedDay: toIndex(on),
  fertilizer: "none",
  agriculturist: false,
  greenhouse: false,
  lastHarvestDay: null,
  ...extra,
});

describe("colheitas", () => {
  const parsnip = crop("parsnip"); // 4 dias
  it("cresce, fica pronto e conta atraso", () => {
    const p = plant("parsnip", d("spring", 1));
    expect(plantingStatus(p, parsnip, d("spring", 2))).toMatchObject({ kind: "growing", days: 3, on: d("spring", 5) });
    expect(plantingStatus(p, parsnip, d("spring", 5))).toEqual({ kind: "ready", since: 0 });
    expect(plantingStatus(p, parsnip, d("spring", 7))).toEqual({ kind: "ready", since: 2 });
  });

  it("fertilizante encurta; quem rebrota conta da última colheita", () => {
    const fast = plant("parsnip", d("spring", 1), { fertilizer: "hyper" });
    expect(plantingStatus(fast, parsnip, d("spring", 1)).kind).toBe("growing");
    const strawberry = crop("strawberry");
    const s = plant("strawberry", d("spring", 1), { lastHarvestDay: toIndex(d("spring", 9)) });
    expect(plantingStatus(s, strawberry, d("spring", 10))).toMatchObject({ kind: "growing", on: d("spring", 9 + strawberry.regrowDays!) });
  });

  it("morre na virada da estação, menos na estufa", () => {
    const p = plant("parsnip", d("spring", 26));
    expect(plantingStatus(p, parsnip, d("spring", 27))).toMatchObject({ kind: "dead", diedOn: d("summer", 1) });
    expect(plantingStatus({ ...p, greenhouse: true }, parsnip, d("summer", 2)).kind).toBe("ready");
    expect(plantingStatus(plant("parsnip", d("summer", 1)), parsnip, d("summer", 1)).kind).toBe("dead");
  });

  it("prontos primeiro, depois por dias que faltam, mortos no fim", () => {
    const list = [plant("parsnip", d("spring", 26)), plant("parsnip", d("spring", 20)), plant("parsnip", d("spring", 24))];
    const sorted = sortByHarvest(list, (p) => crop(p.cropId), d("spring", 25));
    expect(sorted.map((p) => p.plantedDay)).toEqual([toIndex(d("spring", 20)), toIndex(d("spring", 24)), toIndex(d("spring", 26))]);
  });
});

describe("níveis de habilidade", () => {
  it("o aspersor de qualidade sai no nível 6 de Cultivo", () => {
    const quality = craftingRecipes.find((r) => r.itemId === "(O)621");
    expect(quality && requiredLevel(quality, "farming")).toBe(6);
    expect(unlockedAtLevel(craftingRecipes, "farming", 6)).toContain(quality);
  });
});

describe("dá para conseguir hoje", () => {
  const item = (nameEn: string) => items.find((i) => i.nameEn === nameEn)!;
  it("peixe segue estação e clima; sem clima marcado não filtra", () => {
    const catfish = item("Catfish"); // primavera, chuva
    const f = fishByItemId.get(catfish.id);
    expect(availability(catfish, f, d("spring", 3), "rain", festivals)).toBe("today");
    expect(availability(catfish, f, d("spring", 3), "sun", festivals)).toBe("notToday");
    expect(availability(catfish, f, d("spring", 3), null, festivals)).toBe("today");
    expect(availability(catfish, f, d("winter", 3), "rain", festivals)).toBe("notToday");
  });
  it("coleta da estação é de hoje; minério é de qualquer hora", () => {
    expect(availability(item("Wild Horseradish"), undefined, d("spring", 1), null, festivals)).toBe("today");
    expect(availability(item("Wild Horseradish"), undefined, d("summer", 1), null, festivals)).toBe("notToday");
    expect(availability(item("Copper Bar"), undefined, d("summer", 1), null, festivals)).toBe("anytime");
  });
  it("lista só vagas de pacotes abertos, sem os do cofre", () => {
    const all = pendingEntries(bundles, bundles.rooms.map((r) => r.id), new Map());
    expect(all.some((e) => e.bundle.goldCost)).toBe(false);
    const spring = bundles.bundles.find((b) => b.id === "spring-foraging")!;
    const done = new Map([[spring.id, { bundleId: spring.id, delivered: spring.items.map((_, i) => i) }]]);
    expect(pendingEntries(bundles, bundles.rooms.map((r) => r.id), done).some((e) => e.bundle.id === spring.id)).toBe(false);
  });
});
