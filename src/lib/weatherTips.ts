/** Avisos do dia a partir do clima registrado (previsão da TV). */
import type { Fish, Season } from "../data/schema.ts";
import { isRainy } from "./fish.ts";
import type { Weather } from "./calendar.ts";

export interface WeatherTip {
  id: "noWatering" | "rainFish" | "storm" | "greenRain";
  text: string;
}

/**
 * - amanhã chove (chuva, tempestade, chuva verde): a chuva rega os cultivos ao ar livre;
 * - hoje chove: peixes que só aparecem na chuva;
 * - amanhã tem tempestade: raios (para-raios rendem baterias);
 * - chuva verde (Verão, 1.6): árvores e musgo crescem mais.
 * No inverno não há cultivos ao ar livre (só estufa), então não há aviso de rega.
 */
export function weatherTips(
  season: Season,
  tomorrowSeason: Season,
  today: Weather | null,
  tomorrow: Weather | null,
  rainFishToday: readonly string[],
): WeatherTip[] {
  const tips: WeatherTip[] = [];
  if (tomorrow && isRainy(tomorrow) && tomorrowSeason !== "winter")
    tips.push({ id: "noWatering", text: "Amanhã chove: não precisa regar os cultivos ao ar livre." });
  if (tomorrow === "storm") tips.push({ id: "storm", text: "Amanhã tem tempestade: os para-raios carregam baterias." });
  if (tomorrow === "greenRain") tips.push({ id: "greenRain", text: "Amanhã tem chuva verde: árvores e musgo crescem mais rápido." });
  if (today && isRainy(today) && rainFishToday.length && season !== "winter")
    tips.push({ id: "rainFish", text: `Hoje chove: dá para pescar ${listPt(rainFishToday)}.` });
  return tips;
}

/** "A, B e C" */
export function listPt(items: readonly string[], max = 4): string {
  const shown = items.slice(0, max);
  const rest = items.length - shown.length;
  const head = rest > 0 ? [...shown, `mais ${rest}`] : shown;
  return head.length <= 1 ? (head[0] ?? "") : `${head.slice(0, -1).join(", ")} e ${head.at(-1)}`;
}

/** Peixes que só aparecem na chuva e são da estação. */
export function rainOnlyFish(fish: readonly Fish[], season: Season): Fish[] {
  return fish.filter((f) => f.weather === "rain" && f.seasons.includes(season));
}
