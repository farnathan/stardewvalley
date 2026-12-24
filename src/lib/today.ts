/**
 * "Dá para conseguir hoje": um item é de hoje quando só aparece em algumas estações
 * (ou climas) e hoje é uma delas. Peixes seguem estação, clima registrado e Mercado Noturno
 * (fish.ts); os outros itens, as estações das fontes (items.ts).
 */
import type { Festival, Fish, Item, Season } from "../data/schema.ts";
import type { GameDate, Weather } from "./calendar.ts";
import { isCatchable } from "./fish.ts";
import { isInSeason } from "./items.ts";

export type Availability =
  /** Só em algumas estações ou climas, e hoje dá. */
  | "today"
  /** Sem estação: dá a qualquer momento (minério, artesanal, loja...). */
  | "anytime"
  /** Não dá hoje (fora da estação ou do clima). */
  | "notToday";

export function availability(
  item: Pick<Item, "sources">,
  fish: Fish | undefined,
  date: GameDate,
  weather: Weather | null,
  festivals: readonly Festival[],
): Availability {
  if (fish) return isCatchable(fish, { date, weather, time: null, location: null }, festivals) ? "today" : "notToday";
  const s = isInSeason(item, date.season);
  return s === null ? "anytime" : s ? "today" : "notToday";
}

/**
 * Itens que saem com a estação: dá para conseguir nesta estação e não na próxima
 * (peixes pelas estações da pesca; os outros pelas estações das fontes).
 */
export function leavesWithSeason(item: Pick<Item, "sources">, fish: Fish | undefined, season: Season, next: Season): boolean {
  if (fish) return fish.seasons.includes(season) && !fish.seasons.includes(next);
  return isInSeason(item, season) === true && isInSeason(item, next) === false;
}
