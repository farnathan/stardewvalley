/**
 * Barril ou jarra: quanto cada fruta ou legume rende em cada máquina, com as regras de preço
 * e tempo da wiki (artisan.json). Duas comparações: por item (quando sobram máquinas e faltam
 * frutas) e por dia de máquina ocupada (quando faltam máquinas).
 */
import type { Artisan } from "../data/schema.ts";

export const MINUTES_PER_DAY = 1440;

type Rule = Artisan["wine"];

export interface MachineResult {
  kind: "wine" | "juice" | "jelly" | "pickles";
  price: number;
  days: number;
  /** Ganho sobre vender cru, por dia de máquina. */
  gainPerDay: number;
}

export interface ArtisanChoice {
  keg: MachineResult;
  jar: MachineResult;
  /** Vale mais por item. */
  bestItem: "keg" | "jar";
  /** Rende mais por dia de máquina. */
  bestDay: "keg" | "jar";
}

function apply(kind: MachineResult["kind"], r: Rule, base: number): MachineResult {
  const price = Math.floor(r.mult * base + r.add);
  const days = r.minutes / MINUTES_PER_DAY;
  return { kind, price, days, gainPerDay: (price - base) / days };
}

/** Barril e jarra para um item de preço base `base`; null se não é fruta nem legume. */
export function artisanChoice(data: Artisan, itemId: string, base: number): ArtisanChoice | null {
  const fruit = data.fruits.includes(itemId);
  if (!fruit && !data.vegetables.includes(itemId)) return null;
  const keg = fruit ? apply("wine", data.wine, base) : apply("juice", data.juice, base);
  const jar = fruit ? apply("jelly", data.jelly, base) : apply("pickles", data.pickles, base);
  return { keg, jar, bestItem: keg.price >= jar.price ? "keg" : "jar", bestDay: keg.gainPerDay >= jar.gainPerDay ? "keg" : "jar" };
}

/**
 * Preço base a partir do qual o barril passa a ganhar da jarra (por item ou por dia de
 * máquina), para fruta ou legume; null se não passa até 5000g.
 */
export function breakEven(data: Artisan, fruit: boolean, by: "item" | "day"): number | null {
  for (let base = 1; base <= 5000; base++) {
    const keg = apply(fruit ? "wine" : "juice", fruit ? data.wine : data.juice, base);
    const jar = apply(fruit ? "jelly" : "pickles", fruit ? data.jelly : data.pickles, base);
    if (by === "item" ? keg.price >= jar.price : keg.gainPerDay >= jar.gainPerDay) return base;
  }
  return null;
}

export const KIND_LABEL: Record<MachineResult["kind"], string> = {
  wine: "vinho",
  juice: "suco",
  jelly: "geleia",
  pickles: "picles",
};

/** "6,3 dias" ou "2,8 dias". */
export const formatDays = (d: number) => `${d.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${d === 1 ? "dia" : "dias"}`;
