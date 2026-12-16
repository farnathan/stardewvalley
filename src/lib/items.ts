/** Informações derivadas dos itens (dados do jogo). */
import type { Item, Season } from "../data/schema.ts";

const SEASON_PAGES: Record<string, Season> = { Spring: "spring", Summer: "summer", Fall: "fall", Winter: "winter" };

/** Estações citadas nas fontes do item na wiki; vazio quando não depende de estação (ou não se sabe). */
export function itemSeasons(item: Pick<Item, "sources">): Season[] {
  const found = new Set(item.sources.map((s) => SEASON_PAGES[s]).filter((s): s is Season => !!s));
  return (["spring", "summer", "fall", "winter"] as const).filter((s) => found.has(s));
}

/** null quando a wiki não diz a estação. */
export function isInSeason(item: Pick<Item, "sources">, season: Season): boolean | null {
  const seasons = itemSeasons(item);
  return seasons.length ? seasons.includes(season) : null;
}

/**
 * Quão fácil é conseguir o item na estação (menor = mais fácil):
 * 0 da estação (plantação, coleta, pesca), 1 sem estação definida, 2 prato (precisa cozinhar), 3 fora da estação.
 */
export function easeRank(item: Pick<Item, "sources" | "category">, season: Season): number {
  const inSeason = isInSeason(item, season);
  if (inSeason === false) return 3;
  if (item.category === "cooking") return 2;
  return inSeason === true ? 0 : 1;
}

/** Ordena do mais fácil para o mais difícil, mantendo a ordem original nos empates. */
export function sortByEase<T extends Pick<Item, "sources" | "category">>(list: readonly T[], season: Season): T[] {
  return list
    .map((item, i) => ({ item, i, rank: easeRank(item, season) }))
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .map((x) => x.item);
}
