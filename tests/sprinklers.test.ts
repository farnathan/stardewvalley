import { describe, expect, it } from "vitest";
import { crops } from "../src/data/index.ts";
import { layouts } from "../src/data/layouts.ts";
import { greenhouseProfit } from "../src/lib/crops.ts";
import {
  buildGrid,
  optimize,
  placeScarecrows,
  scarecrowsCoverArea,
  scarecrowTiles,
  tilesWatered,
  wateredSet,
  type Area,
} from "../src/lib/sprinklers.ts";

const byId = (id: string) => layouts.sprinklers.find((s) => s.id === id)!;
const gh: Area = { width: layouts.greenhouse.width, height: layouts.greenhouse.height, border: true };

describe("dados do guia", () => {
  it("três aspersores com alcance crescente", () => {
    expect(layouts.sprinklers.map((s) => tilesWatered(s.shape))).toEqual([4, 8, 24]);
    expect(layouts.sprinklers.map((s) => tilesWatered(s.nozzleShape))).toEqual([8, 24, 48]);
    expect(gh).toMatchObject({ width: 12, height: 10 });
  });

  it("espantalhos protegem a área da wiki", () => {
    expect(scarecrowTiles(layouts.scarecrows[0].radius)).toBe(249);
  });
});

describe("otimização da estufa", () => {
  // a referência da wiki deve ser alcançada (ou superada) pela busca
  for (const ref of layouts.greenhouse.reference) {
    it(`${ref.sprinklerId}${ref.nozzle ? " + bico" : ""}: pelo menos ${ref.plants} plantas`, () => {
      const s = byId(ref.sprinklerId);
      const r = optimize(ref.nozzle ? s.nozzleShape : s.shape, gh);
      expect(r.plants).toBeGreaterThanOrEqual(ref.plants);
      expect(r.dry).toBe(0);
    });
  }

  it("o mapa confere com a contagem", () => {
    const shape = byId("iridium").shape;
    const r = optimize(shape, gh);
    const cells = buildGrid(shape, gh, r).flat();
    expect(cells.filter((c) => c === "plant")).toHaveLength(r.plants);
    expect(cells.filter((c) => c === "sprinkler" || c === "borderSprinkler")).toHaveLength(r.sprinklers.length);
    // todo tile marcado como planta é molhado por algum aspersor
    const w = wateredSet(shape, r);
    expect(w.size).toBeGreaterThanOrEqual(r.plants);
  });

  it("sem borda, nenhum aspersor fica fora da área", () => {
    const area: Area = { width: 7, height: 5, border: false };
    const r = optimize(byId("sprinkler").shape, area);
    expect(r.sprinklers.every((p) => p.x >= 0 && p.y >= 0 && p.x < 7 && p.y < 5)).toBe(true);
    expect(r.plants + r.sprinklers.length + r.dry).toBe(35);
  });

  it("o resultado é sempre o mesmo", () => {
    const shape = byId("quality").shape;
    expect(optimize(shape, gh)).toEqual(optimize(shape, gh));
  });
});

describe("espantalhos", () => {
  for (const c of layouts.scarecrows)
    it(`${c.nameEn} cobre áreas de vários tamanhos`, () => {
      for (const [w, h] of [
        [5, 5],
        [20, 13],
        [40, 33],
      ]) {
        const area: Area = { width: w, height: h, border: false };
        const sprinklers = optimize(byId("quality").shape, area, 0).sprinklers;
        const crows = placeScarecrows(c.radius, area, sprinklers);
        expect(scarecrowsCoverArea(c.radius, area, crows)).toBe(true);
        expect(crows.some((p) => sprinklers.some((s) => s.x === p.x && s.y === p.y))).toBe(false);
      }
    });
});

describe("lucro na estufa", () => {
  it("cultivo que rebrota paga a semente uma vez", () => {
    const blueberry = crops.find((c) => c.id === "blueberry")!;
    const r = greenhouseProfit(blueberry)!;
    expect(r.harvests).toBe(Math.floor((112 - 13) / 4) + 1);
    expect(r.profit).toBe(r.harvests * 3 * 50 - 80);
  });
  it("sem rebrota replanta a cada colheita", () => {
    const starfruit = crops.find((c) => c.id === "starfruit")!;
    const r = greenhouseProfit(starfruit)!;
    expect(r.harvests).toBe(Math.floor(112 / 13));
    expect(r.profit).toBe(r.harvests * (750 - 400));
  });
});

it("sem preço de semente, só entra quem rebrota", () => {
  expect(greenhouseProfit(crops.find((c) => c.id === "sweet-gem-berry")!)).toBeNull();
  expect(greenhouseProfit(crops.find((c) => c.id === "ancient-fruit")!)?.knownPrices).toBe(false);
});
