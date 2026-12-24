import { describe, expect, it } from "vitest";
import { artisanData } from "../src/data/artisan.ts";
import { bundles, crops, festivals, itemsById } from "../src/data/index.ts";
import { layouts } from "../src/data/layouts.ts";
import { artisanChoice, breakEven } from "../src/lib/artisan.ts";
import { pendingEntries } from "../src/lib/bundles.ts";
import { areasMaterial, bundleSeeds } from "../src/lib/shopping.ts";

describe("festivais: loja e o que levar (wiki)", () => {
  const byId = new Map(festivals.map((f) => [f.id, f]));
  it("Festival do Ovo vende sementes de morango; a Feira cobra em estrelas", () => {
    const egg = byId.get("egg-festival")!;
    expect(egg.shop.some((s) => itemsById.get(s.itemId)?.nameEn === "Strawberry Seeds" && s.currency === "gold")).toBe(true);
    const fair = byId.get("stardew-valley-fair")!;
    expect(fair.shop.length).toBeGreaterThan(0);
    expect(fair.shop.every((s) => s.currency === "token")).toBe(true);
    expect(fair.grange).toEqual({ items: 9, shared: true });
  });
  it("Luau: itens da melhor reação; Estrela de Inverno: presente vale mais", () => {
    expect(byId.get("luau")!.bring.length).toBeGreaterThan(10);
    expect(byId.get("feast-of-the-winter-star")!.giftMultiplier).toBeGreaterThan(1);
  });
});

describe("barril ou jarra", () => {
  const a = artisanData;
  it("regras da wiki: vinho 3×, suco 2,25×, geleia e picles 2× + 50", () => {
    expect([a.wine.mult, a.juice.mult, a.jelly.mult, a.jelly.add, a.pickles.add]).toEqual([3, 2.25, 2, 50, 50]);
  });
  it("fruta cara vale mais no barril; legume barato, na jarra", () => {
    const fruit = a.fruits[0];
    expect(artisanChoice(a, fruit, 750)!.bestItem).toBe("keg");
    expect(artisanChoice(a, fruit, 750)!.keg.price).toBe(2250);
    const veg = a.vegetables[0];
    expect(artisanChoice(a, veg, 60)!.bestItem).toBe("jar");
    expect(artisanChoice(a, "(O)nada", 100)).toBeNull();
  });
  it("ponto de virada por item: fruta 50g, legume 200g", () => {
    expect(breakEven(a, true, "item")).toBe(50);
    expect(breakEven(a, false, "item")).toBe(200);
  });
});

describe("lista de compras", () => {
  it("sementes dos cultivos que faltam nos pacotes, com a quantidade pedida", () => {
    const seeds = bundleSeeds(pendingEntries(bundles, bundles.rooms.map((r) => r.id), new Map()), crops);
    expect(seeds.length).toBeGreaterThan(3);
    for (const s of seeds) {
      expect(s.crop.seedPrice).toBeTruthy();
      expect(s.quantity).toBeGreaterThan(0);
    }
  });
  it("material das áreas soma barras, bicos e espantalhos", () => {
    const q = layouts.sprinklers.find((s) => s.id === "quality")!;
    const m = areasMaterial(
      [
        { sprinklerId: "quality", sprinklers: 4, nozzle: true, scarecrows: 1 },
        { sprinklerId: "quality", sprinklers: 2, nozzle: false, scarecrows: 0 },
      ],
      layouts.sprinklers,
    );
    expect(m.items.get(q.ingredients[0].itemId)).toBe(q.ingredients[0].quantity * 6);
    expect(m.nozzles).toBe(4);
    expect(m.scarecrows).toBe(1);
  });
});
