/**
 * Modo sem spoilers: decide o que já pode aparecer.
 *
 * Com o modo ligado, só aparece o que pertence a áreas que a fazenda marcou como
 * liberadas e ao ano em que vocês estão. Toda essa decisão fica neste arquivo.
 */
import type { Crop, Festival, Fish, Item, ItemId, Villager } from "../data/schema.ts";
import type { GameDate } from "./calendar.ts";
import { sortByEase } from "./items.ts";

export type Area = "mines" | "skullCavern" | "desert" | "sewers" | "island";

export const AREAS: readonly { id: Area; label: string; hint: string }[] = [
  { id: "mines", label: "Minas", hint: "Abrem na Primavera 5 do Ano 1" },
  { id: "skullCavern", label: "Caverna da Caveira", hint: "No deserto, com a Chave da Caveira" },
  { id: "desert", label: "Deserto", hint: "Depois de consertar o ônibus" },
  { id: "sewers", label: "Esgoto", hint: "Com a Chave Enferrujada" },
  { id: "island", label: "Ilha Gengibre", hint: "Depois de consertar o barco do Willy" },
];

/**
 * Páginas da wiki citadas como fonte de um item (Item.sources) que pertencem a cada área.
 * Um item fica escondido só se todas as fontes dele forem de áreas ainda fechadas.
 */
const AREA_BY_SOURCE: Record<string, Area> = {
  "The Mines": "mines",
  Mining: "mines",
  "Copper Ore": "mines",
  "Iron Ore": "mines",
  "Gold Ore": "mines",
  Geode: "mines",
  "Frozen Geode": "mines",
  "Magma Geode": "mines",
  "Omni Geode": "mines",
  Bats: "mines",
  "Dust Sprite": "mines",
  Duggy: "mines",
  Ghost: "mines",
  "Lava Crab": "mines",
  "Metal Head": "mines",
  "Rock Crab": "mines",
  "Shadow Brute": "mines",
  "Shadow Shaman": "mines",
  Slimes: "mines",
  "Slime Ball": "mines",
  "Skull Cavern": "skullCavern",
  Mummy: "skullCavern",
  Serpent: "skullCavern",
  "Haunted Skull": "skullCavern",
  "The Desert": "desert",
  "the Desert": "desert",
  Oasis: "desert",
  "Desert Trader": "desert",
  "The Sewers": "sewers",
  Krobus: "sewers",
  "Void Chicken": "sewers",
  "Ginger Island": "island",
  "Volcano Dungeon": "island",
  "Mango Tree": "island",
  "Island Trader": "island",
  "Mutant Bug Lair": "sewers",
};

/** Aldeões que só aparecem depois de uma área liberada ou a partir de um ano. */
const VILLAGER_REQUIREMENTS: Record<string, { area?: Area; year?: number }> = {
  kent: { year: 2 },
  leo: { area: "island" },
  dwarf: { area: "mines" },
  sandy: { area: "desert" },
  krobus: { area: "sewers" },
};

/** Festivais que acontecem numa área que precisa ser liberada. */
const FESTIVAL_REQUIREMENTS: Record<string, { area?: Area }> = {
  "desert-festival": { area: "desert" },
};

export interface SpoilerContext {
  /** Modo sem spoilers ligado (padrão). Desligado, tudo aparece. */
  enabled: boolean;
  unlockedAreas: readonly Area[];
  date: GameDate;
}

/** A área já pode aparecer (para dicas e textos que citam a área). */
export function isAreaVisible(ctx: SpoilerContext, area: Area): boolean {
  return !ctx.enabled || ctx.unlockedAreas.includes(area);
}

function allowed(ctx: SpoilerContext, req: { area?: Area; year?: number } | undefined): boolean {
  if (!ctx.enabled || !req) return true;
  if (req.area && !ctx.unlockedAreas.includes(req.area)) return false;
  if (req.year && ctx.date.year < req.year) return false;
  return true;
}

export function areaOfSource(source: string): Area | null {
  return AREA_BY_SOURCE[source] ?? null;
}

/** Áreas de onde o item vem (vazio se vier de algum lugar sem área, como a fazenda). */
export function itemAreas(item: Pick<Item, "sources">): Area[] {
  const areas = item.sources.map(areaOfSource);
  if (areas.length === 0 || areas.some((a) => a === null)) return [];
  return [...new Set(areas as Area[])];
}

export function isItemVisible(ctx: SpoilerContext, item: Pick<Item, "sources">): boolean {
  if (!ctx.enabled) return true;
  const areas = itemAreas(item);
  return areas.length === 0 || areas.some((a) => ctx.unlockedAreas.includes(a));
}

export function isVillagerVisible(ctx: SpoilerContext, v: Pick<Villager, "id">): boolean {
  return allowed(ctx, VILLAGER_REQUIREMENTS[v.id]);
}

export function isFestivalVisible(ctx: SpoilerContext, f: Pick<Festival, "id">): boolean {
  return allowed(ctx, FESTIVAL_REQUIREMENTS[f.id]);
}

/** Separa uma lista de IDs em visíveis e quantos ficaram escondidos. */
export function filterItems(
  ctx: SpoilerContext,
  ids: readonly ItemId[],
  itemsById: ReadonlyMap<string, Item>,
): { visible: Item[]; hidden: number } {
  const visible: Item[] = [];
  let hidden = 0;
  for (const id of ids) {
    const item = itemsById.get(id);
    if (!item) continue;
    if (isItemVisible(ctx, item)) visible.push(item);
    else hidden++;
  }
  return { visible, hidden };
}

/**
 * Até `max` presentes amados do aldeão, sem itens de áreas não liberadas,
 * dos mais fáceis de conseguir na estação para os mais difíceis.
 */
export function suggestedGifts(
  ctx: SpoilerContext,
  v: Villager,
  itemsById: ReadonlyMap<string, Item>,
  max = 3,
  /** Itens que ainda faltam nos pacotes: vão para o fim, para não serem dados de presente. */
  keepForBundles: ReadonlySet<string> = new Set(),
): Item[] {
  const sorted = sortByEase(filterItems(ctx, v.gifts.love.items, itemsById).visible, ctx.date.season);
  return [...sorted.filter((i) => !keepForBundles.has(i.id)), ...sorted.filter((i) => keepForBundles.has(i.id))].slice(0, max);
}

/**
 * O Mercado Joja abandonado (Pacote Desaparecido) só abre depois do Centro Comunitário
 * completo; até lá a sala fica escondida.
 */
export function isRoomVisible(ctx: SpoilerContext, roomId: string, communityCenterDone: boolean): boolean {
  if (!ctx.enabled) return true;
  return roomId !== "abandoned-jojamart" || communityCenterDone;
}

/**
 * Ferramentas que chegam com a história: a peneira vem do Willy depois que a pedra brilhante
 * da ponte some (wiki, Pans), ou seja, com a Sala da Caldeira concluída. Se o jogador já
 * marcou um nível dela, aparece de qualquer jeito.
 */
export function isToolVisible(ctx: SpoilerContext, toolId: string, boilerRoomDone: boolean, alreadyHas: boolean): boolean {
  if (!ctx.enabled || alreadyHas) return true;
  return toolId !== "pan" || boilerRoomDone;
}

/** Cultivo aparece se dá para conseguir a semente fora das áreas fechadas (ex.: Carambola vem do Oásis, no deserto). */
export function isCropVisible(ctx: SpoilerContext, crop: Pick<Crop, "seedSources">): boolean {
  return isItemVisible(ctx, { sources: crop.seedSources });
}

/**
 * Peixe aparece se algum local dele está liberado. Os lendários II (missão do Sr. Qi)
 * só aparecem com a ilha liberada.
 */
/** Bico de pressão: vendido na Sala das Nozes do Sr. Qi, na Ilha Gengibre. */
export function isNozzleVisible(ctx: SpoilerContext): boolean {
  return allowed(ctx, { area: "island" });
}

export function isFishVisible(ctx: SpoilerContext, fish: Pick<Fish, "kind" | "locations">): boolean {
  if (!ctx.enabled) return true;
  if (fish.kind === "legendary2" && !ctx.unlockedAreas.includes("island")) return false;
  return isItemVisible(ctx, { sources: fish.locations.map((l) => l.page ?? "").filter(Boolean) });
}
