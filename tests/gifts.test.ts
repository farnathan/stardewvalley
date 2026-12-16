import { describe, expect, it } from "vitest";
import { villagers } from "../src/data/index.ts";
import { addDays, nextDay, toIndex, type GameDate } from "../src/lib/calendar.ts";
import {
  canGive,
  clampHearts,
  giftsThisWeek,
  giftToday,
  giftWeek,
  giftWeekStart,
  giveGift,
  heartsAfterTap,
  maxHearts,
  pruneGiftLog,
  undoTodayGift,
  type GiftEntry,
} from "../src/lib/gifts.ts";

const d = (year: number, season: GameDate["season"], day: number): GameDate => ({ year, season, day });
const abigail = villagers.find((v) => v.id === "abigail")!; // aniversário: Outono 13 (sábado)
const lewis = villagers.find((v) => v.id === "lewis")!;
const at = (date: GameDate, itemId = "(O)66"): GiftEntry => ({ day: toIndex(date), itemId });

describe("semana dos presentes (começa no domingo)", () => {
  it("segunda a sábado são a mesma semana; o domingo começa outra", () => {
    expect(giftWeek(d(1, "spring", 1))).toBe(giftWeek(d(1, "spring", 6)));
    expect(giftWeek(d(1, "spring", 7))).toBe(giftWeek(d(1, "spring", 6)) + 1);
    expect(giftWeek(d(1, "spring", 7))).toBe(giftWeek(d(1, "spring", 13)));
  });

  it("o domingo 28 e a segunda seguinte (dia 1) são a mesma semana, também na virada do ano", () => {
    expect(giftWeek(d(1, "spring", 28))).toBe(giftWeek(d(1, "summer", 1)));
    expect(giftWeek(d(1, "winter", 28))).toBe(giftWeek(d(2, "spring", 1)));
    expect(giftWeekStart(d(2, "spring", 3))).toEqual(d(1, "winter", 28));
    expect(giftWeekStart(d(1, "spring", 3))).toEqual(d(1, "spring", 1));
  });

  it("o contador semanal zera no domingo (critério de aceite)", () => {
    const log = [at(d(1, "summer", 2)), at(d(1, "summer", 4))]; // terça e quinta
    expect(giftsThisWeek(log, d(1, "summer", 6)).length).toBe(2); // sábado
    expect(giftsThisWeek(log, d(1, "summer", 7)).length).toBe(0); // domingo
  });
});

describe("limite de presentes", () => {
  it("um terceiro presente na mesma semana é bloqueado (critério de aceite)", () => {
    let log: GiftEntry[] = [];
    for (const day of [2, 3]) {
      const r = giveGift(log, d(1, "spring", day), lewis, "(O)24");
      expect(r.ok).toBe(true);
      if (r.ok) log = r.log;
    }
    expect(giveGift(log, d(1, "spring", 4), lewis, "(O)24")).toEqual({ ok: false, reason: "week" });
    // no domingo a semana recomeça
    expect(giveGift(log, d(1, "spring", 7), lewis, "(O)24").ok).toBe(true);
  });

  it("…exceto no aniversário do aldeão (critério de aceite)", () => {
    const log = [at(d(1, "fall", 8)), at(d(1, "fall", 10))]; // seg e qua da semana do dia 13
    expect(canGive(log, d(1, "fall", 12), abigail)).toEqual({ ok: false, reason: "week" });
    expect(canGive(log, d(1, "fall", 13), abigail)).toEqual({ ok: true });
  });

  it("cônjuge: um presente por dia, todos os dias, sem limite da semana (wiki, Friendship)", () => {
    const log = [at(d(1, "spring", 2)), at(d(1, "spring", 3)), at(d(1, "spring", 4))];
    expect(canGive(log, d(1, "spring", 5), lewis)).toEqual({ ok: false, reason: "week" });
    expect(canGive(log, d(1, "spring", 5), abigail, { isSpouse: true })).toEqual({ ok: true });
    expect(canGive(log, d(1, "spring", 4), abigail, { isSpouse: true })).toEqual({ ok: false, reason: "today" });
  });

  it("um presente por dia, mesmo no aniversário", () => {
    const log = [at(d(1, "fall", 13))];
    expect(canGive(log, d(1, "fall", 13), abigail)).toEqual({ ok: false, reason: "today" });
    expect(giftToday(log, d(1, "fall", 13))?.itemId).toBe("(O)66");
  });

  it("desfazer tira só o presente de hoje", () => {
    const log = [at(d(1, "fall", 12)), at(d(1, "fall", 13))];
    expect(undoTodayGift(log, d(1, "fall", 13))).toEqual([at(d(1, "fall", 12))]);
  });

  it("o histórico guarda os últimos presentes, em ordem", () => {
    let date = d(1, "spring", 1);
    let log: GiftEntry[] = [];
    for (let i = 0; i < 40; i++) {
      log = [...log, at(date)];
      date = nextDay(date);
    }
    const pruned = pruneGiftLog(log);
    expect(pruned.length).toBe(20);
    expect(pruned.at(-1)!.day).toBe(toIndex(addDays(d(1, "spring", 1), 39)));
  });
});

describe("corações", () => {
  it("só o cônjuge vai até 14; os outros, até 10", () => {
    expect(maxHearts({ isSpouse: true })).toBe(14);
    expect(maxHearts()).toBe(10);
    expect(clampHearts(12)).toBe(10);
    expect(clampHearts(12, { isSpouse: true })).toBe(12);
    expect(clampHearts(-1)).toBe(0);
  });

  it("tocar no coração n marca n; tocar no último cheio tira um", () => {
    expect(heartsAfterTap(3, 5)).toBe(5);
    expect(heartsAfterTap(5, 5)).toBe(4);
    expect(heartsAfterTap(1, 1)).toBe(0);
  });
});
