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
