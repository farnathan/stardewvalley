/**
 * Peixes: dá para pescar agora? (estação, clima registrado, hora e local)
 */
import type { Festival, Fish } from "../data/schema.ts";
import { festivalsOn, type GameDate, type Weather } from "./calendar.ts";

export interface FishingNow {
  date: GameDate;
  /** Clima de hoje; null quando não foi registrado (não filtra). */
  weather: Weather | null;
  /** Hora do jogo em HHMM (600–2600); null = qualquer hora do dia. */
  time: number | null;
  /** Local (FishLocation.key); null = qualquer local. */
  location: string | null;
}

/** Chuva verde também conta como chuva; neve e vento não. */
export function isRainy(w: Weather): boolean {
  return w === "rain" || w === "storm" || w === "greenRain";
}

export function matchesWeather(fish: Pick<Fish, "weather">, w: Weather | null): boolean {
  if (fish.weather === "any" || w === null) return true;
  return fish.weather === "rain" ? isRainy(w) : !isRainy(w);
}

export function matchesTime(fish: Pick<Fish, "times">, time: number | null): boolean {
  if (time === null) return true;
  return fish.times.some((t) => time >= t.start && time < t.end);
}

export function isCatchable(fish: Fish, now: FishingNow, festivals: readonly Festival[]): boolean {
  if (!fish.seasons.includes(now.date.season)) return false;
  // peixes do Mercado Noturno: só nos dias do mercado
  if (fish.kind === "nightMarket" && !festivalsOn(now.date, festivals).some((f) => f.id === "night-market")) return false;
  if (!matchesWeather(fish, now.weather)) return false;
  if (!matchesTime(fish, now.time)) return false;
  if (now.location !== null && !fish.locations.some((l) => l.key === now.location)) return false;
  return true;
}

export const WEATHER_NEED_LABEL: Record<Fish["weather"], string> = { sun: "sol", rain: "chuva", any: "qualquer clima" };

export const FISH_KIND_LABEL: Record<Fish["kind"], string> = {
  pole: "Vara",
  nightMarket: "Mercado Noturno",
  legendary: "Lendário",
  legendary2: "Lendário II",
  crabPot: "Covo",
};
