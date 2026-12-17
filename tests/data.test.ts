import { layouts } from "../src/data/layouts.ts";
/** Confere os JSON gerados contra os schemas e algumas regras de sanidade. */
import { describe, expect, it } from "vitest";
import { bundles, festivals, items, itemsById, meta, universalGifts, villagers } from "../src/data/index.ts";
import { GameData } from "../src/data/schema.ts";

describe("dados do jogo", () => {
  it("passam nos schemas zod", () => {
    expect(() => GameData.items.parse(items)).not.toThrow();
    expect(() => GameData.villagers.parse(villagers)).not.toThrow();
    expect(() => GameData.universalGifts.parse(universalGifts)).not.toThrow();
    expect(() => GameData.festivals.parse(festivals)).not.toThrow();
    expect(() => GameData.bundles.parse(bundles)).not.toThrow();
    expect(() => GameData.meta.parse(meta)).not.toThrow();
    expect(() => GameData.layouts.parse(layouts)).not.toThrow();
  });

  it("todo aldeão tem aniversário e pelo menos um presente amado", () => {
    expect(villagers.length).toBeGreaterThanOrEqual(30);
    for (const v of villagers) {
      expect(v.birthday, v.nameEn).toBeTruthy();
      expect(v.gifts.love.items.length, v.nameEn).toBeGreaterThan(0);
    }
  });

  it("não há dois aldeões com o mesmo aniversário", () => {
    const days = villagers.map((v) => `${v.birthday.season}-${v.birthday.day}`);
    expect(new Set(days).size).toBe(days.length);
  });

  it("todo ID usado existe em items.json", () => {
    const used = [
      ...villagers.flatMap((v) => Object.values(v.gifts).flatMap((g) => g.items)),
      ...bundles.bundles.flatMap((b) => [...b.items.map((i) => i.itemId), ...(b.reward ? [b.reward.itemId] : [])]),
      ...Object.values(universalGifts).flatMap((g) => g.items),
    ];
    for (const id of used) expect(itemsById.has(id), id).toBe(true);
  });

  it("todo pacote está em uma sala e todas as salas existem", () => {
    const inRooms = new Set(bundles.rooms.flatMap((r) => r.bundleIds));
    for (const b of bundles.bundles) {
      expect(inRooms.has(b.id), b.id).toBe(true);
      expect(bundles.rooms.some((r) => r.id === b.roomId), b.id).toBe(true);
    }
  });

  it("os festivais cobrem as 4 estações", () => {
    expect(new Set(festivals.map((f) => f.season)).size).toBe(4);
  });
});

describe("imagens (da wiki)", () => {
  it("quase todo item e todo aldeão e pacote têm ícone com endereço da wiki", async () => {
    const { items, villagers, bundles } = await import("../src/data/index.ts");
    const withImage = items.filter((i) => i.image).length;
    expect(withImage / items.length).toBeGreaterThan(0.95);
    for (const v of villagers) expect(v.image, v.id).toMatch(/^https:\/\/stardewvalleywiki\.com\/mediawiki\/images\//);
    for (const b of bundles.bundles) expect(b.image, b.id).toBeTruthy();
    // ícone, não retrato
    for (const v of villagers) expect(v.image, v.id).toMatch(/_Icon\.png$/);
  });
});

describe("receitas de criação", () => {
  it("todas as 149 da Perfeição têm ingredientes e a mesma key da coleção", async () => {
    const { craftingRecipes, collections } = await import("../src/data/extra.ts");
    expect(craftingRecipes).toHaveLength(collections.crafting.length);
    const keys = new Set(collections.crafting.map((e) => e.key));
    for (const r of craftingRecipes) {
      expect(keys.has(r.key), r.key).toBe(true);
      expect(r.ingredients.length, r.key).toBeGreaterThan(0);
    }
  });
});
