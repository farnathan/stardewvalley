/**
 * Presentes e corações (por jogador; ver coop.ts).
 *
 * Regras do jogo (wiki, página Friendship, seção Gifts):
 * - um presente por dia para cada aldeão;
 * - até dois por semana, e a semana dos presentes começa no domingo;
 * - no aniversário sempre dá para presentear, mesmo depois de dois na semana;
 * - o cônjuge aceita um presente por dia, todos os dias (sem o limite da semana).
 * Corações (Friendship): o cônjuge vai até 14; os outros aldeões, até 10.
 */
import { fromIndex, isBirthday, toIndex, weekday, type GameDate } from "./calendar.ts";
import type { Villager } from "../data/schema.ts";

export const GIFTS_PER_WEEK = 2;
export const POINTS_PER_HEART = 250;

export interface GiftEntry {
  /** Dia do jogo (toIndex). */
  day: number;
  itemId: string;
}

/**
 * Semana dos presentes: começa no domingo. Como o dia 1 é segunda, os domingos são
 * os dias 7, 14, 21 e 28; a semana do domingo 28 continua na segunda seguinte (dia 1).
 */
export function giftWeekOfIndex(day: number): number {
  return Math.floor((day + 1) / 7);
}

export function giftWeek(d: GameDate): number {
  return giftWeekOfIndex(toIndex(d));
}

/** Primeiro dia (domingo) da semana de presentes da data; no Ano 1 começa na Primavera 1. */
export function giftWeekStart(d: GameDate): GameDate {
  return fromIndex(Math.max(0, giftWeek(d) * 7 - 1));
}

export function giftsThisWeek(log: readonly GiftEntry[], d: GameDate): GiftEntry[] {
  const week = giftWeek(d);
  return log.filter((g) => giftWeekOfIndex(g.day) === week);
}

export function giftToday(log: readonly GiftEntry[], d: GameDate): GiftEntry | null {
  const day = toIndex(d);
  return log.find((g) => g.day === day) ?? null;
}

export type GiftCheck = { ok: true } | { ok: false; reason: "today" | "week" };

export const GIFT_BLOCK_MESSAGE: Record<"today" | "week", string> = {
  today: "Já ganhou presente hoje.",
  week: "Já ganhou 2 presentes nesta semana. A semana recomeça no domingo.",
};

export interface GiftOptions {
  /** O aldeão é cônjuge do jogador. */
  isSpouse?: boolean;
}

/** Pode dar um presente hoje? */
export function canGive(
  log: readonly GiftEntry[],
  d: GameDate,
  villager: Pick<Villager, "birthday">,
  opts: GiftOptions = {},
): GiftCheck {
  if (giftToday(log, d)) return { ok: false, reason: "today" };
  if (!opts.isSpouse && !isBirthday(villager, d) && giftsThisWeek(log, d).length >= GIFTS_PER_WEEK)
    return { ok: false, reason: "week" };
  return { ok: true };
}

/** Guarda só o necessário: a semana atual e os últimos presentes para o histórico. */
export function pruneGiftLog(log: readonly GiftEntry[], keep = 20): GiftEntry[] {
  return [...log].sort((a, b) => a.day - b.day).slice(-keep);
}

/** Registra um presente se as regras deixarem. Devolve o novo log ou o motivo do bloqueio. */
export function giveGift(
  log: readonly GiftEntry[],
  d: GameDate,
  villager: Pick<Villager, "birthday">,
  itemId: string,
  opts: GiftOptions = {},
): { ok: true; log: GiftEntry[] } | { ok: false; reason: "today" | "week" } {
  const check = canGive(log, d, villager, opts);
  if (!check.ok) return check;
  return { ok: true, log: pruneGiftLog([...log, { day: toIndex(d), itemId }]) };
}

/** Desfaz o presente de hoje (toque errado). */
export function undoTodayGift(log: readonly GiftEntry[], d: GameDate): GiftEntry[] {
  const day = toIndex(d);
  return log.filter((g) => g.day !== day);
}

// ---------------------------------------------------------------- corações

/**
 * Aldeões que podem morar com o jogador sem casar (colega de quarto). A wiki (Krobus, Roommate)
 * diz que as regras são quase as do casamento, e presentes não estão entre as exceções:
 * presente todo dia e 14 corações.
 */
export const ROOMMATE_IDS: readonly string[] = ["krobus"];

/** Pode virar cônjuge ou colega de quarto? */
export function canLiveWith(v: { id: string; marriageable: boolean }): boolean {
  return v.marriageable || ROOMMATE_IDS.includes(v.id);
}

export const MAX_HEARTS = 10;
export const MAX_HEARTS_SPOUSE = 14;

/** Só o cônjuge vai até 14 corações; os demais (inclusive casáveis com buquê) até 10. */
export function maxHearts(opts: GiftOptions = {}): number {
  return opts.isSpouse ? MAX_HEARTS_SPOUSE : MAX_HEARTS;
}

export function clampHearts(hearts: number, opts: GiftOptions = {}): number {
  return Math.max(0, Math.min(maxHearts(opts), Math.round(hearts)));
}

/**
 * Toque no coração n: marca n corações; tocar no último coração cheio tira um
 * (para corrigir sem precisar de outro botão).
 */
export function heartsAfterTap(current: number, tapped: number): number {
  return tapped === current ? tapped - 1 : tapped;
}

// ---------------------------------------------------------------- presentes da semana

/** Dias até a semana dos presentes recomeçar (no domingo). Domingo: 7 (a semana acabou de começar). */
export function daysUntilGiftReset(d: GameDate): number {
  const toSunday = (6 - weekday(d) + 7) % 7;
  return toSunday === 0 ? 7 : toSunday;
}

export interface GiftPending<V> {
  villager: V;
  hearts: number;
  /** Presentes já dados nesta semana. */
  given: number;
  /** Já ganhou presente hoje (fica na lista, no fim, para dar para desfazer). */
  today: boolean;
}

/**
 * Quem ainda pode ganhar presente nesta semana: aldeões com amizade marcada (corações ou
 * presentes), abaixo do máximo de corações e com vaga na semana. Quem ganhou presente hoje
 * fica no fim (o toque não some com a linha). Antes, quem ganhou menos presentes na semana;
 * empatados, quem tem mais corações.
 */
export function giftsPending<V extends Pick<Villager, "id" | "birthday">>(
  villagers: readonly V[],
  friendships: ReadonlyMap<string, { hearts: number; gifts: GiftEntry[] }>,
  d: GameDate,
  spouseId: string | null = null,
): GiftPending<V>[] {
  const out: GiftPending<V>[] = [];
  for (const v of villagers) {
    const f = friendships.get(v.id);
    if (!f || (f.hearts === 0 && f.gifts.length === 0)) continue;
    const isSpouse = v.id === spouseId;
    if (f.hearts >= maxHearts({ isSpouse })) continue;
    const today = giftToday(f.gifts, d) !== null;
    if (!today && !canGive(f.gifts, d, v, { isSpouse }).ok) continue;
    out.push({ villager: v, hearts: f.hearts, given: giftsThisWeek(f.gifts, d).length, today });
  }
  return out.sort((a, b) => Number(a.today) - Number(b.today) || a.given - b.given || b.hearts - a.hearts);
}
