import { describe, expect, it } from "vitest";
import { festivals, itemsById, villagers } from "../src/data/index.ts";
import type { Item } from "../src/data/schema.ts";
import {
  filterItems,
  isFestivalVisible,
  isItemVisible,
  isVillagerVisible,
  itemAreas,
  suggestedGifts,
  type SpoilerContext,
} from "../src/lib/spoilers.ts";

const ctx = (over: Partial<SpoilerContext> = {}): SpoilerContext => ({
  enabled: true,
  unlockedAreas: [],
  date: { year: 1, season: "spring", day: 1 },
  ...over,
});
const item = (sources: string[]): Item => ({ id: "(O)1", nameEn: "x", namePt: "x", sources, category: "other", price: null, image: null });
const villager = (id: string) => villagers.find((v) => v.id === id)!;

describe("itens", () => {
  it("item só de área fechada fica escondido; com outra fonte, aparece", () => {
    expect(isItemVisible(ctx(), item(["The Mines"]))).toBe(false);
    expect(isItemVisible(ctx(), item(["The Mines", "Fishing"]))).toBe(true);
    expect(isItemVisible(ctx({ unlockedAreas: ["mines"] }), item(["The Mines"]))).toBe(true);
    expect(isItemVisible(ctx(), item([]))).toBe(true);
  });

  it("item de duas áreas aparece quando qualquer uma está liberada", () => {
    expect(itemAreas(item(["Skull Cavern", "The Desert"]))).toEqual(["skullCavern", "desert"]);
    expect(isItemVisible(ctx({ unlockedAreas: ["desert"] }), item(["Skull Cavern", "The Desert"]))).toBe(true);
  });

  it("modo desligado mostra tudo", () => {
    expect(isItemVisible(ctx({ enabled: false }), item(["Ginger Island"]))).toBe(true);
  });

  it("conta os escondidos", () => {
    const amethyst = itemsById.get("(O)66")!; // Ametista: mineração
    const pumpkin = itemsById.get("(O)276")!; // Abóbora: plantação
    const r = filterItems(ctx(), [amethyst.id, pumpkin.id], itemsById);
    expect(r.visible.map((i) => i.id)).toEqual([pumpkin.id]);
    expect(r.hidden).toBe(1);
  });
});

describe("presentes sugeridos no aniversário (critério de aceite)", () => {
  it("até 3 presentes amados, sem itens de áreas não liberadas", () => {
    for (const v of villagers) {
      const gifts = suggestedGifts(ctx(), v, itemsById);
      expect(gifts.length).toBeLessThanOrEqual(3);
      for (const g of gifts) {
        expect(v.gifts.love.items).toContain(g.id);
        expect(isItemVisible(ctx(), g)).toBe(true);
      }
    }
  });

  it("Abigail: a Ametista (minas) só aparece depois de liberar as minas", () => {
    const abigail = villager("abigail");
    expect(suggestedGifts(ctx(), abigail, itemsById).map((i) => i.id)).not.toContain("(O)66");
    expect(suggestedGifts(ctx({ unlockedAreas: ["mines"] }), abigail, itemsById)[0].id).toBe("(O)66");
  });
});

describe("aldeões e festivais", () => {
  it("Kent só aparece no Ano 2", () => {
    expect(isVillagerVisible(ctx(), villager("kent"))).toBe(false);
    expect(isVillagerVisible(ctx({ date: { year: 2, season: "spring", day: 1 } }), villager("kent"))).toBe(true);
  });

  it("Leo precisa da ilha, Sandy do deserto, Anão das minas, Krobus do esgoto", () => {
    expect(isVillagerVisible(ctx(), villager("leo"))).toBe(false);
    expect(isVillagerVisible(ctx({ unlockedAreas: ["island"] }), villager("leo"))).toBe(true);
    expect(isVillagerVisible(ctx(), villager("sandy"))).toBe(false);
    expect(isVillagerVisible(ctx(), villager("dwarf"))).toBe(false);
    expect(isVillagerVisible(ctx(), villager("krobus"))).toBe(false);
    expect(isVillagerVisible(ctx(), villager("abigail"))).toBe(true);
  });

  it("Festival do Deserto precisa do deserto; os outros aparecem sempre", () => {
    const desert = festivals.find((f) => f.id === "desert-festival")!;
    expect(isFestivalVisible(ctx(), desert)).toBe(false);
    expect(isFestivalVisible(ctx({ unlockedAreas: ["desert"] }), desert)).toBe(true);
    expect(festivals.filter((f) => !isFestivalVisible(ctx(), f)).map((f) => f.id)).toEqual(["desert-festival"]);
  });

  it("as regras de spoiler apontam para aldeões e festivais que existem", () => {
    for (const id of ["kent", "leo", "dwarf", "sandy", "krobus"]) expect(villager(id), id).toBeTruthy();
    expect(festivals.some((f) => f.id === "desert-festival")).toBe(true);
  });
});

describe("presentes x pacotes", () => {
  it("item que ainda falta num pacote vai para o fim da sugestão", () => {
    const abigail = villager("abigail");
    const ctxFall = ctx({ date: { year: 1, season: "fall", day: 13 }, unlockedAreas: ["mines"] });
    const normal = suggestedGifts(ctxFall, abigail, itemsById, 8);
    const first = normal[0];
    const kept = suggestedGifts(ctxFall, abigail, itemsById, 8, new Set([first.id]));
    expect(kept.at(-1)!.id).toBe(first.id);
    expect(kept.length).toBe(normal.length);
  });
});
