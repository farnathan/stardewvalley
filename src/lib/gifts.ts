/**
 * Presentes e corações (por jogador; ver coop.ts).
 *
 * Regras do jogo (wiki, página Friendship, seção Gifts):
 * - um presente por dia para cada aldeão;
 * - até dois por semana, e a semana dos presentes começa no domingo;
 * - no aniversário sempre dá para presentear, mesmo depois de dois na semana.
 */
import { fromIndex, isBirthday, toIndex, type GameDate } from "./calendar.ts";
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

/** Pode dar um presente hoje? */
export function canGive(log: readonly GiftEntry[], d: GameDate, villager: Pick<Villager, "birthday">): GiftCheck {
  if (giftToday(log, d)) return { ok: false, reason: "today" };
  if (!isBirthday(villager, d) && giftsThisWeek(log, d).length >= GIFTS_PER_WEEK)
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
): { ok: true; log: GiftEntry[] } | { ok: false; reason: "today" | "week" } {
  const check = canGive(log, d, villager);
  if (!check.ok) return check;
  return { ok: true, log: pruneGiftLog([...log, { day: toIndex(d), itemId }]) };
}

/** Desfaz o presente de hoje (toque errado). */
export function undoTodayGift(log: readonly GiftEntry[], d: GameDate): GiftEntry[] {
  const day = toIndex(d);
  return log.filter((g) => g.day !== day);
}

// ---------------------------------------------------------------- corações

/** Casáveis vão até 14 corações (casados); os demais até 10. */
export function maxHearts(v: Pick<Villager, "marriageable">): number {
  return v.marriageable ? 14 : 10;
}

export function clampHearts(v: Pick<Villager, "marriageable">, hearts: number): number {
  return Math.max(0, Math.min(maxHearts(v), Math.round(hearts)));
}

/**
 * Toque no coração n: marca n corações; tocar no último coração cheio tira um
 * (para corrigir sem precisar de outro botão).
 */
export function heartsAfterTap(current: number, tapped: number): number {
  return tapped === current ? tapped - 1 : tapped;
}
