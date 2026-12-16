/**
 * Datas do jogo: 4 estações de 28 dias, o dia 1 de cada estação é segunda-feira.
 * Toda lógica de datas do site fica aqui.
 */
import type { Festival, Season, Villager } from "../data/schema.ts";

export interface GameDate {
  year: number;
  season: Season;
  day: number;
}

export const SEASONS: readonly Season[] = ["spring", "summer", "fall", "winter"];
export const DAYS_PER_SEASON = 28;
export const DAYS_PER_YEAR = DAYS_PER_SEASON * SEASONS.length;
export const FIRST_DATE: GameDate = { year: 1, season: "spring", day: 1 };

export const SEASON_LABEL: Record<Season, string> = {
  spring: "Primavera",
  summer: "Verão",
  fall: "Outono",
  winter: "Inverno",
};

/** Índice 0 = segunda-feira. */
export const WEEKDAYS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"] as const;
export const WEEKDAYS_SHORT = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"] as const;

/** Dias desde Primavera 1 do Ano 1 (que é o dia 0). */
export function toIndex(d: GameDate): number {
  return (d.year - 1) * DAYS_PER_YEAR + SEASONS.indexOf(d.season) * DAYS_PER_SEASON + (d.day - 1);
}

export function fromIndex(index: number): GameDate {
  const i = Math.max(0, Math.floor(index));
  return {
    year: Math.floor(i / DAYS_PER_YEAR) + 1,
    season: SEASONS[Math.floor((i % DAYS_PER_YEAR) / DAYS_PER_SEASON)],
    day: (i % DAYS_PER_SEASON) + 1,
  };
}

export function isValidDate(d: GameDate): boolean {
  return (
    Number.isInteger(d.year) &&
    d.year >= 1 &&
    SEASONS.includes(d.season) &&
    Number.isInteger(d.day) &&
    d.day >= 1 &&
    d.day <= DAYS_PER_SEASON
  );
}

/** Soma (ou subtrai) dias. Nunca volta antes de Primavera 1 do Ano 1. */
export function addDays(d: GameDate, n: number): GameDate {
  return fromIndex(toIndex(d) + n);
}

export const nextDay = (d: GameDate) => addDays(d, 1);
export const previousDay = (d: GameDate) => addDays(d, -1);

export function sameDate(a: GameDate, b: GameDate): boolean {
  return a.year === b.year && a.season === b.season && a.day === b.day;
}

export function compareDates(a: GameDate, b: GameDate): number {
  return toIndex(a) - toIndex(b);
}

/** 0 = segunda ... 6 = domingo. */
export function weekday(d: GameDate): number {
  return (d.day - 1) % 7;
}

export const isSunday = (d: GameDate) => weekday(d) === 6;

/** Segunda-feira da semana da data (as semanas não cruzam estações: 28 = 4 × 7). */
export function weekStart(d: GameDate): GameDate {
  return addDays(d, -weekday(d));
}

/** Chave estável para guardar coisas por dia, ex.: "1-spring-13". */
export function dateKey(d: GameDate): string {
  return `${d.year}-${d.season}-${d.day}`;
}

export function parseDateKey(key: string): GameDate | null {
  const m = key.match(/^(\d+)-(spring|summer|fall|winter)-(\d+)$/);
  if (!m) return null;
  const d = { year: Number(m[1]), season: m[2] as Season, day: Number(m[3]) };
  return isValidDate(d) ? d : null;
}

/** "Primavera 13" */
export function formatDay(d: Pick<GameDate, "season" | "day">): string {
  return `${SEASON_LABEL[d.season]} ${d.day}`;
}

/** "Sexta, Primavera 13 · Ano 1" */
export function formatDate(d: GameDate): string {
  return `${WEEKDAYS[weekday(d)]}, ${formatDay(d)} · Ano ${d.year}`;
}

// ---------------------------------------------------------------- aniversários e festivais

export function birthdaysOn(d: Pick<GameDate, "season" | "day">, villagers: readonly Villager[]): Villager[] {
  return villagers.filter((v) => v.birthday.season === d.season && v.birthday.day === d.day);
}

export function isBirthday(v: Pick<Villager, "birthday">, d: Pick<GameDate, "season" | "day">): boolean {
  return v.birthday.season === d.season && v.birthday.day === d.day;
}

export function festivalsOn(d: Pick<GameDate, "season" | "day">, festivals: readonly Festival[]): Festival[] {
  return festivals.filter((f) => f.season === d.season && d.day >= f.startDay && d.day <= f.endDay);
}

export interface Upcoming<T> {
  item: T;
  date: GameDate;
  inDays: number;
}

/** Próximos eventos a partir de `from` (inclusive), olhando até um ano à frente. */
function upcoming<T>(from: GameDate, on: (d: GameDate) => T[], limit: number, includeToday: boolean): Upcoming<T>[] {
  const out: Upcoming<T>[] = [];
  const seen = new Set<T>();
  for (let i = includeToday ? 0 : 1; i <= DAYS_PER_YEAR && out.length < limit; i++) {
    const date = addDays(from, i);
    for (const item of on(date)) {
      if (seen.has(item)) continue; // festival de vários dias conta uma vez
      seen.add(item);
      out.push({ item, date, inDays: i });
    }
  }
  return out;
}

export function upcomingFestivals(from: GameDate, festivals: readonly Festival[], limit = 1, includeToday = true) {
  return upcoming(from, (d) => festivalsOn(d, festivals), limit, includeToday);
}

export function upcomingBirthdays(from: GameDate, villagers: readonly Villager[], limit = 1, includeToday = false) {
  return upcoming(from, (d) => birthdaysOn(d, villagers), limit, includeToday);
}

/** Próxima vez (hoje ou depois) que cai em estação+dia: usado nas notas do Calendário. */
export function nextOccurrence(today: GameDate, d: Pick<GameDate, "season" | "day">): GameDate {
  const sameYear = { year: today.year, season: d.season, day: d.day };
  return toIndex(sameYear) >= toIndex(today) ? sameYear : { ...sameYear, year: today.year + 1 };
}

/** "hoje", "amanhã", "em 3 dias" */
export function relativeDays(n: number): string {
  if (n === 0) return "hoje";
  if (n === 1) return "amanhã";
  return `em ${n} dias`;
}

// ---------------------------------------------------------------- clima

export type Weather = "sun" | "rain" | "storm" | "wind" | "snow" | "greenRain";

export const WEATHER_LABEL: Record<Weather, string> = {
  sun: "Sol",
  rain: "Chuva",
  storm: "Tempestade",
  wind: "Vento",
  snow: "Neve",
  greenRain: "Chuva verde",
};

export const WEATHER_EMOJI: Record<Weather, string> = {
  sun: "☀️",
  rain: "🌧️",
  storm: "⛈️",
  wind: "🍃",
  snow: "❄️",
  greenRain: "🌿",
};

/** Climas que a previsão da TV pode mostrar em cada estação. */
export const WEATHER_BY_SEASON: Record<Season, readonly Weather[]> = {
  spring: ["sun", "rain", "storm", "wind"],
  summer: ["sun", "rain", "storm", "greenRain"],
  fall: ["sun", "rain", "storm", "wind"],
  winter: ["sun", "snow"],
};

/** Climas registrados, por dia (dateKey). Cada registro vale só para o dia dele. */
export type Forecasts = Record<string, Weather>;

export function weatherOn(forecasts: Forecasts, d: GameDate): Weather | null {
  return forecasts[dateKey(d)] ?? null;
}

/** Registra (ou apaga, com null) o clima de amanhã. Devolve um novo objeto. */
export function setTomorrowWeather(forecasts: Forecasts, today: GameDate, weather: Weather | null): Forecasts {
  const key = dateKey(nextDay(today));
  const next = { ...forecasts };
  if (weather) next[key] = weather;
  else delete next[key];
  return next;
}

/** Remove registros de mais de uma semana atrás, para o objeto não crescer sem fim. */
export function pruneForecasts(forecasts: Forecasts, today: GameDate, keepDays = 7): Forecasts {
  const min = toIndex(today) - keepDays;
  return Object.fromEntries(
    Object.entries(forecasts).filter(([k]) => {
      const d = parseDateKey(k);
      return d !== null && toIndex(d) >= min;
    }),
  );
}
