import { describe, expect, it } from "vitest";
import { festivals } from "../src/data/index.ts";
import { toolsData } from "../src/data/tools.ts";
import { GameData } from "../src/data/schema.ts";
import { toIndex } from "../src/lib/calendar.ts";
import { atClint, blacksmithClosedFor, nextLevel, pickupDay, remainingCost, toolAtKey } from "../src/lib/tools.ts";

const tool = (id: string) => toolsData.tools.find((t) => t.id === id)!;

describe("ferreiro", () => {
  it("dados batem com o schema; 2 dias de melhoria", () => {
    expect(() => GameData.tools.parse(toolsData)).not.toThrow();
    expect(toolsData.upgradeDays).toBe(2);
    expect(tool("hoe").levels.map((l) => l.namePt)).toEqual(["Enxada", "Enxada de Cobre", "Enxada de Aço", "Enxada de Ouro", "Enxada de Irídio"]);
    expect(tool("pan").levels).toHaveLength(4);
  });

  it("custo do que falta soma ouro e barras", () => {
    const c = remainingCost(tool("watering-can"), 0);
    expect(c.gold).toBe(2000 + 5000 + 10000 + 25000);
    expect([...c.bars.values()]).toEqual([5, 5, 5, 5]);
    expect(remainingCost(tool("watering-can"), 4).gold).toBe(0);
    expect(nextLevel(tool("axe"), 4)).toBeNull();
    expect(nextLevel(tool("axe"), 0)?.nameEn).toBe("Copper Axe");
  });

  it("pronta em 2 dias; festival com a loja fechada empurra um dia", () => {
    const d = (season: "spring" | "summer" | "fall", day: number) => toIndex({ year: 1, season, day });
    expect(pickupDay(d("spring", 1), 2, festivals)).toBe(d("spring", 3));
    // Festival do Ovo (Primavera 13) fecha a cidade
    expect(blacksmithClosedFor({ year: 1, season: "spring", day: 13 }, festivals)).toBe(true);
    expect(pickupDay(d("spring", 11), 2, festivals)).toBe(d("spring", 14));
    // a Dança das Águas-vivas é à noite: a loja abre de dia
    expect(blacksmithClosedFor({ year: 1, season: "summer", day: 28 }, festivals)).toBe(false);
  });

  it("acha a ferramenta com o Clint pelos contadores", () => {
    const stats = new Map([[toolAtKey("pickaxe"), 10]]);
    expect(atClint(toolsData.tools, (k) => stats.get(k) ?? 0)).toMatchObject({ tool: { id: "pickaxe" }, ready: 9 });
    expect(atClint(toolsData.tools, () => 0)).toBeNull();
  });
});

describe("ferreiro no co-op", () => {
  it("lista a ferramenta com o Clint de cada jogador, com o nível de cada um", async () => {
    const { clintForPlayers, toolAtKey: at, toolLevelKey: lv } = await import("../src/lib/tools.ts");
    const stats = [
      { playerId: 1, itemId: at("watering-can"), quantity: 5 },
      { playerId: 2, itemId: lv("pickaxe"), quantity: 2 },
      { playerId: 2, itemId: at("pickaxe"), quantity: 8 },
      { playerId: 3, itemId: lv("axe"), quantity: 4 },
      { playerId: 3, itemId: at("axe"), quantity: 9 }, // já no máximo: não aparece
    ];
    const list = clintForPlayers(toolsData.tools, stats, [1, 2, 3]);
    expect(list.map((c) => [c.playerId, c.tool.id, c.level, c.ready])).toEqual([
      [1, "watering-can", 0, 4],
      [2, "pickaxe", 2, 7],
    ]);
  });
});

describe("peneira e spoilers", () => {
  it("só aparece com a Sala da Caldeira concluída, ou se o jogador já tem", async () => {
    const { isToolVisible } = await import("../src/lib/spoilers.ts");
    const ctx = { enabled: true, unlockedAreas: [], date: { year: 1, season: "spring" as const, day: 1 } };
    expect(isToolVisible(ctx, "pan", false, false)).toBe(false);
    expect(isToolVisible(ctx, "pan", true, false)).toBe(true);
    expect(isToolVisible(ctx, "pan", false, true)).toBe(true);
    expect(isToolVisible(ctx, "hoe", false, false)).toBe(true);
    expect(isToolVisible({ ...ctx, enabled: false }, "pan", false, false)).toBe(true);
  });
});
